import {
  message,
  type SignalClient,
  type SignalServer,
  type Lifecycle,
} from "@picknote/shared-types";
export const transitions: Record<Lifecycle, readonly Lifecycle[]> = {
  idle: ["connecting", "negotiating", "closed"],
  connecting: ["negotiating", "disconnected", "failed", "closed"],
  "awaiting-approval": ["negotiating", "closed"],
  negotiating: ["connected", "disconnected", "failed", "closed"],
  connected: ["disconnected", "failed", "negotiating", "closed"],
  disconnected: ["negotiating", "connected", "failed", "closed"],
  failed: ["negotiating", "closed"],
  closed: ["negotiating"],
};
export function nextState(current: Lifecycle, next: Lifecycle): Lifecycle {
  if (current === next) return next;
  if (!transitions[current].includes(next))
    throw new Error(`Invalid lifecycle transition ${current} → ${next}`);
  return next;
}
export type PeerCallbacks = {
  canSignal?: () => boolean;
  state: (s: Lifecycle) => void;
  log: (text: string) => void;
  data: (data: string | ArrayBuffer) => void;
  channel: (channel: RTCDataChannel | undefined) => void;
};
export class PeerLink {
  pc?: RTCPeerConnection;
  channel?: RTCDataChannel;
  state: Lifecycle = "idle";
  private recovery?: ReturnType<typeof setTimeout>;
  private recoverAttempts = 0;
  private candidates: RTCIceCandidateInit[] = [];
  private chain = Promise.resolve();
  private timeout?: ReturnType<typeof setTimeout>;
  private generation = 0;
  configuration: RTCConfiguration = { iceServers: [] };
  constructor(
    readonly role: "host" | "tablet",
    private readonly signal: (m: SignalClient) => void,
    private readonly callbacks: PeerCallbacks,
  ) {}
  private change(next: Lifecycle) {
    this.state = nextState(this.state, next);
    this.callbacks.state(next);
  }
  private reset() {
    ++this.generation;
    clearTimeout(this.timeout);
    clearTimeout(this.recovery);
    this.candidates = [];
    this.callbacks.channel(undefined);
    if (this.channel) {
      this.channel.onclose = null;
      this.channel.onerror = null;
      this.channel.onmessage = null;
      this.channel.close();
    }
    if (this.pc) {
      this.pc.onconnectionstatechange = null;
      this.pc.onicecandidate = null;
      this.pc.ondatachannel = null;
      this.pc.close();
    }
    this.channel = undefined;
    this.pc = undefined;
  }
  private create() {
    this.reset();
    this.change("negotiating");
    if (typeof RTCPeerConnection === "undefined")
      throw new Error(
        "RTCPeerConnection unavailable; use a supported browser and trusted HTTPS",
      );
    const pc = new RTCPeerConnection(this.configuration);
    this.pc = pc;
    const generation = this.generation;
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        try {
          this.signal(
            message({
              type: "ice",
              candidate: {
                ...e.candidate.toJSON(),
                candidate: e.candidate.candidate,
              },
            }),
          );
        } catch {
          this.callbacks.log(
            "ICE signaling unavailable; reconnect and retry negotiation",
          );
        }
      }
    };
    pc.ondatachannel = (e) => this.attach(e.channel);
    pc.onconnectionstatechange = () => {
      if (generation !== this.generation) return;
      const state = pc.connectionState;
      this.callbacks.log(`Peer connection: ${state}`);
      if (state === "failed")
        this.fail("ICE connection failed; check Wi-Fi isolation / STUN / TURN");
      else if (state === "disconnected") {
        this.change("disconnected");
        this.scheduleRecovery(2000);
      } else if (state === "connected" && this.channel?.readyState === "open")
        this.change("connected");
    };
    this.timeout = setTimeout(() => {
      if (this.state !== "connected" && generation === this.generation)
        this.fail("Negotiation timed out after 15 seconds");
    }, 15_000);
    return pc;
  }
  private attach(channel: RTCDataChannel) {
    if (
      channel.label !== "picknote-v1" ||
      !channel.ordered ||
      channel.maxRetransmits !== null ||
      channel.maxPacketLifeTime !== null
    ) {
      channel.close();
      this.fail("Unexpected unreliable channel");
      return;
    }
    this.channel = channel;
    channel.binaryType = "arraybuffer";
    channel.onopen = () => {
      clearTimeout(this.timeout);
      clearTimeout(this.recovery);
      this.recoverAttempts = 0;
      this.change("connected");
      this.callbacks.channel(channel);
      void this.reportRoute().catch(() =>
        this.callbacks.log("Selected candidate pair unavailable"),
      );
    };
    channel.onclose = () => {
      this.callbacks.channel(undefined);
      if (this.state !== "closed" && this.state !== "failed") {
        this.change("disconnected");
        this.scheduleRecovery(500);
      }
    };
    channel.onerror = () => this.fail("DataChannel error");
    channel.onmessage = (e) => {
      if (typeof e.data === "string" || e.data instanceof ArrayBuffer)
        this.callbacks.data(e.data);
      else this.fail("Unsupported DataChannel frame");
    };
  }
  private fail(reason: string) {
    clearTimeout(this.timeout);
    if (this.state !== "closed") this.change("failed");
    this.callbacks.log(reason);
    this.callbacks.channel(undefined);
    this.scheduleRecovery(1000);
  }
  private scheduleRecovery(delay: number) {
    if (
      this.role !== "host" ||
      this.recoverAttempts >= 2 ||
      this.callbacks.canSignal?.() === false
    )
      return;
    clearTimeout(this.recovery);
    this.recovery = setTimeout(
      () => {
        if (this.state === "connected" || this.state === "closed") return;
        this.recoverAttempts++;
        this.callbacks.log(`Automatic renegotiation ${this.recoverAttempts}/2`);
        void this.restart().catch((e) => this.fail(String(e)));
      },
      delay * 2 ** this.recoverAttempts,
    );
  }
  async start() {
    if (this.role !== "host") return;
    const pc = this.create();
    this.attach(pc.createDataChannel("picknote-v1", { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    this.signal(message({ type: "offer", sdp: pc.localDescription!.sdp }));
  }
  handle(m: SignalServer) {
    this.chain = this.chain
      .then(async () => {
        if (
          (m.type === "resumed" && m.peerOnline) ||
          (m.type === "peer-status" && m.online)
        ) {
          if (this.role === "host" && this.state !== "connected")
            await this.restart();
        } else if (m.type === "approved") {
          if (this.role === "host") await this.start();
          else this.create();
        } else if (m.type === "restart") {
          if (this.role === "host") await this.start();
          else this.create();
        } else if (m.type === "offer" && this.role === "tablet") {
          const pc = this.pc ?? this.create();
          await pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
          await this.flushCandidates(pc);
          await pc.setLocalDescription(await pc.createAnswer());
          this.signal(
            message({ type: "answer", sdp: pc.localDescription!.sdp }),
          );
        } else if (m.type === "answer" && this.role === "host" && this.pc) {
          await this.pc.setRemoteDescription({ type: "answer", sdp: m.sdp });
          await this.flushCandidates(this.pc);
        } else if (m.type === "ice") {
          if (this.pc?.remoteDescription)
            await this.pc.addIceCandidate(m.candidate);
          else {
            if (this.candidates.length >= 256)
              throw new Error("Too many early ICE candidates");
            this.candidates.push(m.candidate);
          }
        } else if (m.type === "ended") this.close();
      })
      .catch((e) =>
        this.fail(`Negotiation: ${e instanceof Error ? e.message : String(e)}`),
      );
    return this.chain;
  }
  private async flushCandidates(pc: RTCPeerConnection) {
    for (const candidate of this.candidates.splice(0))
      await pc.addIceCandidate(candidate);
  }
  async restart() {
    this.signal(message({ type: "restart" }));
    if (this.role === "host") await this.start();
    else this.create();
  }
  get maxMessageSize() {
    const n = this.pc?.sctp?.maxMessageSize;
    return n && Number.isFinite(n) ? n : 65536;
  }
  async reportRoute() {
    if (!this.pc) return;
    const stats = await this.pc.getStats();
    let pair: any;
    stats.forEach((s: any) => {
      if (s.type === "transport" && s.selectedCandidatePairId)
        pair = stats.get(s.selectedCandidatePairId);
    });
    if (!pair)
      stats.forEach((s: any) => {
        if (
          s.type === "candidate-pair" &&
          s.nominated &&
          s.state === "succeeded"
        )
          pair = s;
      });
    if (pair) {
      const local = stats.get(pair.localCandidateId),
        remote = stats.get(pair.remoteCandidateId);
      this.callbacks.log(
        `Selected route: ${local?.candidateType === "relay" || remote?.candidateType === "relay" ? "relayed" : "direct"} (${local?.candidateType ?? "unknown"} / ${remote?.candidateType ?? "unknown"})`,
      );
    } else this.callbacks.log("Selected candidate pair unavailable");
  }
  close() {
    this.reset();
    this.change("closed");
  }
}
