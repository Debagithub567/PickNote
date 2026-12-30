import {
  SignalLink,
  PeerLink,
  ChannelTransfers,
  pairingURL,
} from "@picknote/connection";
import {
  message,
  signalClientSchema,
  type SignalServer,
} from "@picknote/shared-types";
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
  signalState = "connecting";
  joining = false;
  channelOpenedAt = 0;
  readonly validJoinLink: boolean;
  private pairingStatus: string;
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
    private notebookState?: {
      current?: () => string | undefined;
      received?: (epoch: string | undefined) => void;
    },
  ) {
    this.validJoinLink =
      !tablet || signalClientSchema.safeParse(this.joinRequest()).success;
    this.pairingStatus = tablet
      ? this.validJoinLink
        ? "Tap Request to join, then approve the request on the laptop. Signaling alone does not connect the peer."
        : "Pairing link is incomplete or invalid. Create a fresh session on the laptop and scan its new QR."
      : "Create a session, scan its QR on the tablet, then request to join and approve here.";
    this.key = "picknote-combined-session-" + (tablet ? "tablet" : "host");
    this.signal = new SignalLink(
      (m) => {
        this.handle(m);
        void this.peer.handle(m);
      },
      (state) => {
        this.signalState = state;
        this.online = state === "online";
        if (!this.online) this.joining = false;
        this.log("Signaling: " + state);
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
            this.channelOpenedAt = Date.now();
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
              notebookState,
            );
            if (tablet) this.delivery.announceNotebook();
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
    const endpoint = new URL("/signal", location.origin);
    endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    this.log("Signaling endpoint: " + endpoint.href);
    this.signal.connect();
    this.expiry = setInterval(() => {
      if (this.tablet && this.ready && !this.delivery?.notebookConfirmed) {
        try {
          this.delivery?.announceNotebook();
        } catch {
          /* Retry on the next tick. */
        }
      }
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
      this.pairingStatus =
        "Session ready. Scan this QR on the tablet and tap Request to join; then approve here.";
      this.persist();
      this.log("Session created; scan QR and approve tablet");
    } else if (m.type === "join-pending") {
      this.pending = m;
      this.pairingStatus =
        "Tablet is waiting. Tap Approve on this laptop to connect the devices.";
      this.update();
      this.log("Tablet join received; approve on the laptop");
    } else if (m.type === "waiting") {
      this.pairingStatus =
        "Request received. Waiting for approval on the laptop; Peer stays idle until approved.";
      this.log("Join received by server; waiting for laptop approval");
    } else if (m.type === "approved") {
      this.session = {
        ...this.session,
        sessionId: m.sessionId,
        secret: m.secret,
        expiresAt: m.expiresAt,
      };
      this.pending = undefined;
      this.joining = false;
      this.pairingStatus =
        "Pairing approved; establishing the peer connection.";
      this.persist();
      this.log("Pairing approved; starting WebRTC negotiation");
    } else if (m.type === "ended") this.end("Session " + m.reason);
    else if (m.type === "rejected") {
      this.joining = false;
      this.pairingStatus =
        "Join rejected or timed out. Tap Request to join again and approve on the laptop.";
      this.log("Join rejected or timed out; request again");
    } else if (m.type === "resumed") {
      this.pairingStatus = m.peerOnline
        ? "Pairing restored; reconnecting the devices."
        : "Pairing restored; open the paired device, or end this session and create a fresh one.";
    } else if (m.type === "error") {
      this.joining = false;
      if (m.code === "join-unavailable")
        this.pairingStatus =
          "Pairing link is expired or unavailable. Create a fresh session on the laptop and scan its new QR.";
      this.log("Signaling: " + m.code);
      if (["resume-unavailable", "participant-online"].includes(m.code))
        this.end("Cannot resume; pair again");
    }
    this.update();
  }
  private end(reason: string) {
    this.session = undefined;
    this.pending = undefined;
    this.joining = false;
    this.pairingStatus =
      reason + ". Create a fresh session on the laptop and scan its new QR.";
    this.peer.close();
    this.persist();
    this.log(reason);
  }
  create() {
    this.signal.send(message({ type: "session-create" }));
  }
  private joinRequest() {
    return message({
      type: "join",
      sessionId: this.join.get("session") ?? "",
      token: this.join.get("token") ?? "",
      name: "Samsung tablet",
    });
  }
  requestJoin() {
    if (!this.validJoinLink || this.joining || this.session) return;
    this.signal.send(signalClientSchema.parse(this.joinRequest()));
    this.joining = true;
    this.pairingStatus =
      "Request sent. Approve the tablet on the laptop to start the peer connection.";
    this.log("Join requested; waiting for laptop approval");
    this.update();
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
      this.pairingStatus =
        "Join rejected. The tablet can request to join again.";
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
  get pairingHint() {
    if (!this.online)
      return "Waiting for signaling; once online, complete device pairing below.";
    if (this.ready)
      return "Devices connected. Pick frame on the laptop to save slides automatically on the tablet.";
    if (this.peer.state === "negotiating")
      return "Pairing approved; connecting devices. Keep both tabs open.";
    if (["failed", "disconnected"].includes(this.peer.state))
      return "Peer disconnected. Keep both devices on the same Wi-Fi and use Reconnect peer in Connection and diagnostics.";
    return this.pairingStatus;
  }
  close() {
    clearInterval(this.expiry);
    this.delivery?.close();
    this.transfers?.close();
    this.peer.close();
    this.signal.close();
  }
}
