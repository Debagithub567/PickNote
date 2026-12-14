import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  SignalLink,
  PeerLink,
  ChannelTransfers,
  PeerCommands,
  pairingURL,
} from "@picknote/connection";
import {
  message,
  type SignalServer,
  type SignalClient,
} from "@picknote/shared-types";
type Body<T> = T extends unknown ? Omit<T, "v" | "requestId"> : never;
type Session = {
  sessionId: string;
  token?: string;
  secret: string;
  expiresAt: number;
};
export function App() {
  const join = new URLSearchParams(location.hash.slice(1));
  const isTablet = join.has("session");
  const [signal, setSignal] = useState("offline"),
    [state, setState] = useState("idle");
  const [session, setSession] = useState<Session>(),
    [pending, setPending] = useState<{ joinId: string; name: string }>();
  const [base, setBase] = useState(
    import.meta.env.VITE_PAIRING_BASE_URL ??
      (location.hostname === "localhost" || location.hostname === "127.0.0.1"
        ? ""
        : location.origin),
  );
  const [requireHttps, setRequireHttps] = useState(
    !!import.meta.env.VITE_PAIRING_BASE_URL?.startsWith("https:"),
  );
  const [qr, setQr] = useState(""),
    [link, setLink] = useState(""),
    [logs, setLogs] = useState<string[]>([]),
    [sample, setSample] = useState<Blob>();
  const commandsRef = useRef<PeerCommands | undefined>(undefined);
  const sendImageRef = useRef<() => Promise<void>>(async () => {});
  const [latency, setLatency] = useState("Not measured");
  const transfersRef = useRef<ChannelTransfers | undefined>(undefined);
  const sampleRef = useRef<Blob | undefined>(undefined);
  sampleRef.current = sample;
  const imageURL = useRef("");
  const [busy, setBusy] = useState(false),
    [sentCount, setSentCount] = useState(0),
    [receivedCount, setReceivedCount] = useState(0);
  const [received, setReceived] = useState(""),
    [metrics, setMetrics] = useState("No transfer yet");
  const storageKey = `picknote-s0-${isTablet ? "tablet" : "host"}`;
  const signalRef = useRef<SignalLink | undefined>(undefined),
    sessionRef = useRef<Session | undefined>(undefined);
  const persist = (s: Session | undefined) => {
    sessionRef.current = s;
    setSession(s);
    try {
      if (s) sessionStorage.setItem(storageKey, JSON.stringify(s));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* refresh recovery unavailable */
    }
  };
  const log = (text: string) =>
    setLogs((old) =>
      [`${new Date().toLocaleTimeString()} ${text}`, ...old].slice(0, 120),
    );
  const peerRef = useRef<PeerLink | undefined>(undefined);
  const onPeerData = useRef<(data: string | ArrayBuffer) => void>(() => {});
  const onPeerChannel = useRef<(channel: RTCDataChannel | undefined) => void>(
    () => {},
  );
  const onPeerSignal = useRef<(m: SignalServer) => void>(() => {});
  const send = (body: Body<SignalClient>) => {
    try {
      signalRef.current?.send(message(body));
    } catch (e) {
      log(String(e));
    }
  };
  useEffect(() => {
    const client = new SignalLink(
      (m) => {
        if (m.type === "session-created") {
          const s = {
            sessionId: m.sessionId,
            token: m.token,
            secret: m.secret,
            expiresAt: m.expiresAt,
          };
          persist(s);
          setState("awaiting-approval");
          log("Session created (10 minute maximum)");
        } else if (m.type === "join-pending") {
          setPending(m);
          log("Tablet requests approval");
        } else if (m.type === "waiting") setState("awaiting-approval");
        else if (m.type === "approved") {
          const s = {
            ...sessionRef.current,
            sessionId: m.sessionId,
            secret: m.secret,
            expiresAt: m.expiresAt,
          };
          persist(s);
          setPending(undefined);
          setState("negotiating");
          log("Approved; peer negotiation starting");
        } else if (m.type === "resumed") {
          setState(
            peerRef.current?.state === "connected"
              ? "connected"
              : m.peerOnline
                ? "negotiating"
                : "disconnected",
          );
          log(
            `Signaling session resumed (${m.role}); peer ${m.peerOnline ? "online" : "offline"}`,
          );
        } else if (m.type === "rejected") {
          setState("rejected");
          log("Join rejected or approval timed out");
        } else if (m.type === "ended") {
          persist(undefined);
          setPending(undefined);
          setState("closed");
          log(`Session ended: ${m.reason}`);
        } else if (m.type === "error") {
          log(`Signaling: ${m.code}`);
          if (["resume-unavailable", "participant-online"].includes(m.code)) {
            persist(undefined);
            peerRef.current?.close();
            setState("closed");
            log(
              "Cannot resume; open the pairing link again or create a new session",
            );
          }
        }
        onPeerSignal.current(m);
      },
      (status) => {
        setSignal(status);
        if (status === "online" && sessionRef.current) {
          const s = sessionRef.current;
          try {
            client.send(
              message({
                type: "resume",
                sessionId: s.sessionId,
                secret: s.secret,
              }),
            );
          } catch (e) {
            log(String(e));
          }
        } else if (status.startsWith("offline"))
          log(
            "Signaling unavailable; existing peer traffic may continue during the 30 second grace period",
          );
      },
    );
    signalRef.current = client;
    onPeerChannel.current = (channel) => {
      commandsRef.current?.close();
      commandsRef.current = undefined;
      transfersRef.current?.close();
      transfersRef.current = undefined;
      if (channel) {
        commandsRef.current = new PeerCommands(
          (m) => transfersRef.current!.send(m),
          {
            log,
            latency: (ms, kind) => setLatency(`${kind}: ${ms.toFixed(2)} ms`),
            capture: () => {
              if (!isTablet) void sendImageRef.current();
              else log("Capture request ignored: this is the tablet role");
            },
          },
        );
        transfersRef.current = new ChannelTransfers(
          channel,
          () => peerRef.current!.maxMessageSize,
          {
            log,
            app: (m) => commandsRef.current?.handle(m),
            received: (blob, metrics) => {
              if (imageURL.current) URL.revokeObjectURL(imageURL.current);
              imageURL.current = URL.createObjectURL(blob);
              setReceived(imageURL.current);
              setMetrics(JSON.stringify(metrics, null, 2));
              setReceivedCount((n) => n + 1);
              log("Image received; SHA-256 verified");
            },
          },
        );
      }
    };
    onPeerData.current = (data) => transfersRef.current?.handle(data);
    const peer = new PeerLink(
      isTablet ? "tablet" : "host",
      (m) => client.send(m),
      {
        canSignal: () => client.online,
        state: setState,
        log,
        data: (d) => onPeerData.current(d),
        channel: (c) => onPeerChannel.current(c),
      },
    );
    peerRef.current = peer;
    onPeerSignal.current = (m) => peer.handle(m);
    try {
      const stored = JSON.parse(
        sessionStorage.getItem(storageKey) ?? "null",
      ) as Session | null;
      if (
        stored &&
        /^[a-f0-9]{64}$/.test(stored.secret) &&
        stored.expiresAt > Date.now() &&
        (!isTablet || stored.sessionId === join.get("session"))
      ) {
        persist(stored);
        setState("connecting");
      } else sessionStorage.removeItem(storageKey);
    } catch {
      log("Stored session unavailable; pair again");
    }
    client.connect();
    const expiry = setInterval(() => {
      if (sessionRef.current && Date.now() >= sessionRef.current.expiresAt) {
        persist(undefined);
        setPending(undefined);
        peer.close();
        setState("closed");
        log("Session expired locally; create a new session");
      }
    }, 1000);
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => {
        peer.configuration = { iceServers: c.iceServers };
        if (!import.meta.env.VITE_PAIRING_BASE_URL && c.pairingBaseUrl) {
          setBase(c.pairingBaseUrl);
          setRequireHttps(c.pairingBaseUrl.startsWith("https:"));
        }
      })
      .catch(() => log("Cannot load LAN configuration"));
    fetch("/sample-1920x1080.png")
      .then((r) => r.blob())
      .then(setSample)
      .catch(() => log("Sample unavailable"));
    return () => {
      clearInterval(expiry);
      transfersRef.current?.close();
      peer.close();
      client.close();
      if (imageURL.current) URL.revokeObjectURL(imageURL.current);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    setQr("");
    setLink("");
    if (!session?.token) return;
    if (!base) {
      log(
        "No reachable pairing endpoint configured. Start pnpm dev:lan for physical tablet testing.",
      );
      return;
    }
    try {
      const url = pairingURL(
        base,
        session.sessionId,
        session.token,
        requireHttps,
      );
      setLink(url);
      QRCode.toDataURL(url)
        .then((image) => {
          if (alive) setQr(image);
        })
        .catch(() => log("QR generation failed; use a shorter pairing URL"));
    } catch (e) {
      log(String(e));
    }
    return () => {
      alive = false;
    };
  }, [session?.token, base, requireHttps]);
  const peerReady = state === "connected";
  const sendImage = async () => {
    if (!sampleRef.current || !transfersRef.current) return;
    setBusy(true);
    try {
      const m = await transfersRef.current.sendImage(sampleRef.current);
      setMetrics(JSON.stringify(m, null, 2));
      setSentCount((n) => n + 1);
      log("Image acknowledged; SHA-256 verified");
    } catch (e) {
      log(String(e));
    } finally {
      setBusy(false);
    }
  };
  sendImageRef.current = sendImage;
  const command = (action: "capture" | "ping" | "test") => {
    try {
      commandsRef.current?.[action]();
    } catch (e) {
      log(String(e));
    }
  };
  return (
    <main>
      <h1>PickNote S0 · {isTablet ? "Tablet" : "Host"}</h1>
      <p>Connectivity experiment. No notebook data is stored on the server.</p>
      {!window.isSecureContext && (
        <p role="alert">
          Trusted HTTPS is required for tablet integrity verification. See the
          setup instructions.
        </p>
      )}
      <p>
        Signaling: <strong data-testid="signal-state">{signal}</strong> · Peer:{" "}
        <strong data-testid="peer-state">{state}</strong>
      </p>
      {session && (
        <p>
          Session expires: {new Date(session.expiresAt).toLocaleTimeString()}
        </p>
      )}
      {!isTablet ? (
        <section>
          <button
            disabled={signal !== "online" || !!session}
            onClick={() => send({ type: "session-create" })}
          >
            Create session
          </button>
          <label>
            Pairing base URL
            <input
              aria-label="Pairing base URL"
              value={base}
              onChange={(e) => setBase(e.target.value)}
            />
          </label>
          {qr && (
            <img width="240" height="240" alt="Pairing QR code" src={qr} />
          )}{" "}
          {link && (
            <p>
              <a data-testid="pairing-link" href={link}>
                Open tablet pairing link
              </a>
              <br />
              <small>{link}</small>
            </p>
          )}
          {pending && (
            <p>
              {pending.name} requests access.{" "}
              <button
                onClick={() =>
                  send({ type: "approve", joinId: pending.joinId })
                }
              >
                Approve
              </button>{" "}
              <button
                onClick={() => {
                  send({ type: "reject", joinId: pending.joinId });
                  setPending(undefined);
                }}
              >
                Reject
              </button>
            </p>
          )}
          <label>
            PNG / JPEG sample
            <input
              aria-label="Select image"
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setSample(f);
              }}
            />
          </label>
          <p>
            Default sample: 1920 × 1080 PNG. Selected bytes: {sample?.size ?? 0}
          </p>
          <button
            disabled={!peerReady || busy || !sample}
            onClick={() => void sendImage()}
          >
            Send image
          </button>
          <button disabled={!peerReady} onClick={() => command("test")}>
            Send test message
          </button>
        </section>
      ) : (
        <section>
          <button
            disabled={
              signal !== "online" || state === "awaiting-approval" || !!session
            }
            onClick={() =>
              send({
                type: "join",
                sessionId: join.get("session")!,
                token: join.get("token")!,
                name: "Tablet",
              })
            }
          >
            Request to join
          </button>
          <button disabled={!peerReady} onClick={() => command("capture")}>
            Capture request
          </button>
        </section>
      )}
      <section>
        <button disabled={!peerReady} onClick={() => command("ping")}>
          Ping peer
        </button>
        <button onClick={() => signalRef.current?.connect()}>
          Reconnect signaling
        </button>
        <button
          disabled={!session || signal !== "online"}
          onClick={() =>
            void peerRef.current?.restart().catch((e) => log(String(e)))
          }
        >
          Reconnect peer
        </button>
        <button disabled={!session} onClick={() => send({ type: "terminate" })}>
          {isTablet ? "Leave session" : "Disconnect"}
        </button>
      </section>
      <p>
        Sent: <span data-testid="sent-count">{sentCount}</span> · Received:{" "}
        <span data-testid="received-count">{receivedCount}</span>
      </p>
      <p>
        Round trip: <span data-testid="latency">{latency}</span>
      </p>
      <pre data-testid="metrics">{metrics}</pre>
      {received && (
        <img className="received" alt="Received image" src={received} />
      )}
      <h2>Diagnostics</h2>
      <button
        disabled={signal !== "online"}
        onClick={() => signalRef.current?.interrupt()}
      >
        Interrupt signaling
      </button>
      <button
        disabled={!peerReady}
        onClick={() => peerRef.current?.channel?.close()}
      >
        Close DataChannel
      </button>
      <pre data-testid="logs">{logs.join("\n")}</pre>
    </main>
  );
}
