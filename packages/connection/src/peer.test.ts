import { it, expect, vi } from "vitest";
import { nextState, PeerLink } from "./peer";
it("tracks connection lifecycle and rejects healthy state after closure", () => {
  let state = nextState("idle", "negotiating");
  state = nextState(state, "connected");
  state = nextState(state, "disconnected");
  state = nextState(state, "negotiating");
  state = nextState(state, "connected");
  state = nextState(state, "closed");
  expect(state).toBe("closed");
  expect(() => nextState(state, "connected")).toThrow();
  expect(nextState("failed", "negotiating")).toBe("negotiating");
});
it("queues early ICE until remote SDP and bounds automatic negotiation retries", async () => {
  vi.useFakeTimers();
  const calls: string[] = [];
  let offers = 0;
  class PC {
    remoteDescription: unknown;
    localDescription: unknown;
    constructor() {}
    close() {}
    async createOffer() {
      offers++;
      return { type: "offer", sdp: "offer" };
    }
    async createAnswer() {
      return { type: "answer", sdp: "answer" };
    }
    async setRemoteDescription(value: unknown) {
      calls.push("remote");
      this.remoteDescription = value;
    }
    async setLocalDescription(value: unknown) {
      this.localDescription = value;
    }
    async addIceCandidate() {
      if (!this.remoteDescription) throw new Error("Remote SDP missing");
      calls.push("candidate");
    }
    createDataChannel() {
      return {
        label: "picknote-v1",
        ordered: true,
        maxRetransmits: null,
        maxPacketLifeTime: null,
        close() {},
      };
    }
  }
  vi.stubGlobal("RTCPeerConnection", PC);
  const callbacks = {
    canSignal: () => true,
    state: () => {},
    log: () => {},
    data: () => {},
    channel: () => {},
  };
  const tablet = new PeerLink("tablet", () => {}, callbacks),
    host = new PeerLink("host", () => {}, callbacks);
  try {
    const envelope = { v: 1 as const, requestId: crypto.randomUUID() };
    await tablet.handle({
      ...envelope,
      type: "approved",
      role: "tablet",
      sessionId: crypto.randomUUID(),
      secret: "a".repeat(64),
      expiresAt: Date.now() + 60_000,
    });
    await tablet.handle({
      ...envelope,
      type: "ice",
      candidate: { candidate: "candidate" },
    });
    expect(calls).toEqual([]);
    await tablet.handle({ ...envelope, type: "offer", sdp: "offer" });
    expect(calls).toEqual(["remote", "candidate"]);
    tablet.close();
    await host.start();
    await vi.advanceTimersByTimeAsync(100_000);
    expect(offers).toBe(3);
    expect(host.state).toBe("failed");
  } finally {
    tablet.close();
    host.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
