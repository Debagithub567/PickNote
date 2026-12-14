import {
  SignalLink,
  PeerLink,
  ChannelTransfers,
  pairingURL,
} from "@picknote/connection";
import { message, type SignalServer } from "@picknote/shared-types";
import { NotebookDelivery } from "@picknote/notebook/delivery";
import type { Descriptor } from "@picknote/notebook";
import type { TransferMetrics } from "@picknote/connection";
type Session = {
  sessionId: string;
  secret: string;
  expiresAt: number;
  token?: string;
};
export class CombinedSession {
  signal: SignalLink;
  peer: PeerLink;
  transfers?: ChannelTransfers;
  delivery?: NotebookDelivery;
  session?: Session;
  pending?: { joinId: string; name: string };
  online = false;
  private expiry: ReturnType<typeof setInterval>;
  private key: string;
  private join = new URLSearchParams(location.hash.slice(1));
  constructor(
    readonly tablet: boolean,
    private update: () => void,
    private log: (s: string) => void,
    receive: (
      blob: Blob,
      d: Descriptor,
      m: TransferMetrics,
    ) => Promise<Record<string, number>>,
    known: (d: Descriptor) => boolean,
  ) {
    this.key = "picknote-combined-session-" + (tablet ? "tablet" : "host");
    this.signal = new SignalLink(
      (m) => {
        this.handle(m);
        void this.peer.handle(m);
      },
      (state) => {
        this.online = state === "online";
        if (this.online && this.session) {
          try {
            this.signal.send(
              message({
                type: "resume",
                sessionId: this.session.sessionId,
                secret: this.session.secret,
              }),
            );
          } catch {
            this.log("Resume unavailable; pair again");
          }
        }
        this.update();
      },
    );
    this.peer = new PeerLink(
      tablet ? "tablet" : "host",
      (m) => this.signal.send(m),
      {
        canSignal: () => this.signal.online,
        state: () => update(),
        log,
        data: (d) => this.transfers?.handle(d),
        channel: (c) => {
          this.delivery?.close();
          this.delivery = undefined;
          this.transfers?.close();
          this.transfers = undefined;
          if (c) {
            this.transfers = new ChannelTransfers(
              c,
              () => this.peer.maxMessageSize,
              {
                log,
                received: (b, m) => {
                  if (tablet) void this.delivery?.received(b, m);
                  else log("Unexpected tablet image ignored");
                },
                app: (m) => this.delivery?.control(m),
              },
            );
            this.delivery = new NotebookDelivery(
              this.transfers,
              receive,
              log,
              known,
            );
          }
          update();
        },
      },
    );
    try {
      const s = JSON.parse(sessionStorage.getItem(this.key) ?? "null");
      if (
        s &&
        /^[a-f0-9-]{36}$/.test(s.sessionId) &&
        /^[a-f0-9]{64}$/.test(s.secret) &&
        s.expiresAt > Date.now() &&
        (!tablet || s.sessionId === this.join.get("session"))
      )
        this.session = s;
    } catch {
      log("Session recovery unavailable");
    }
    this.signal.connect();
    this.expiry = setInterval(() => {
      if (this.session && this.session.expiresAt <= Date.now())
        this.end("Session expired; create a new session");
    }, 500);
  }
  private persist() {
    if (this.session)
      sessionStorage.setItem(this.key, JSON.stringify(this.session));
    else sessionStorage.removeItem(this.key);
    this.update();
  }
  private handle(m: SignalServer) {
    if (m.type === "session-created") {
      this.session = m;
      this.persist();
      this.log("Session created; scan QR and approve tablet");
    } else if (m.type === "join-pending") {
      this.pending = m;
      this.update();
    } else if (m.type === "approved") {
      this.session = {
        ...this.session,
        sessionId: m.sessionId,
        secret: m.secret,
        expiresAt: m.expiresAt,
      };
      this.pending = undefined;
      this.persist();
    } else if (m.type === "ended") this.end("Session " + m.reason);
    else if (m.type === "rejected")
      this.log("Join rejected or timed out; request again");
    else if (m.type === "error") {
      this.log("Signaling: " + m.code);
      if (["resume-unavailable", "participant-online"].includes(m.code))
        this.end("Cannot resume; pair again");
    }
    this.update();
  }
  private end(reason: string) {
    this.session = undefined;
    this.pending = undefined;
    this.peer.close();
    this.persist();
    this.log(reason);
  }
  create() {
    this.signal.send(message({ type: "session-create" }));
  }
  requestJoin() {
    this.signal.send(
      message({
        type: "join",
        sessionId: this.join.get("session") ?? "",
        token: this.join.get("token") ?? "",
        name: "Samsung tablet",
      }),
    );
  }
  approve() {
    if (this.pending)
      this.signal.send(
        message({ type: "approve", joinId: this.pending.joinId }),
      );
  }
  reject() {
    if (this.pending) {
      this.signal.send(
        message({ type: "reject", joinId: this.pending.joinId }),
      );
      this.pending = undefined;
      this.update();
    }
  }
  terminate() {
    this.signal.send(message({ type: "terminate" }));
  }
  pairing(base: string) {
    const s = this.session;
    if (!s?.token) return "";
    if (__COMBINED_LOCAL_TEST__ && base === "http://localhost:5190") {
      const u = new URL(base);
      u.hash = new URLSearchParams({
        session: s.sessionId,
        token: s.token,
      }).toString();
      return u.href;
    }
    return pairingURL(base, s.sessionId, s.token, base.startsWith("https:"));
  }
  get ready() {
    return (
      !!this.session &&
      this.session.expiresAt > Date.now() &&
      this.peer.state === "connected" &&
      !!this.delivery
    );
  }
  close() {
    clearInterval(this.expiry);
    this.delivery?.close();
    this.transfers?.close();
    this.peer.close();
    this.signal.close();
  }
}
