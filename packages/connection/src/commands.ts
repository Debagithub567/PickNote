import { message, type AppMessage } from "@picknote/shared-types";
export class PeerCommands {
  private seen = new Set<string>();
  private pending = new Map<
    string,
    {
      started: number;
      timer: ReturnType<typeof setTimeout>;
      kind: "ping" | "command";
    }
  >();
  constructor(
    private readonly send: (m: AppMessage) => void,
    private readonly callbacks: {
      capture: () => void;
      log: (s: string) => void;
      latency: (ms: number, kind: string) => void;
    },
    private readonly now = () => performance.now(),
  ) {}
  handle(m: AppMessage) {
    if (m.type === "pong" || m.type === "command-ack") {
      const p = this.pending.get(m.replyTo);
      if (
        p &&
        ((m.type === "pong" && p.kind === "ping") ||
          (m.type === "command-ack" && p.kind === "command"))
      ) {
        clearTimeout(p.timer);
        this.pending.delete(m.replyTo);
        const ms = this.now() - p.started;
        this.callbacks.latency(ms, p.kind);
        this.callbacks.log(
          `${p.kind === "ping" ? "Ping" : "Capture request"} acknowledged in ${ms.toFixed(2)} ms`,
        );
      }
      return;
    }
    if (m.type === "ping") {
      this.send(message({ type: "pong", replyTo: m.requestId }));
      return;
    }
    if (m.type === "command") {
      this.send(message({ type: "command-ack", replyTo: m.requestId }));
      if (this.seen.has(m.requestId)) return;
      this.remember(m.requestId);
      this.callbacks.log("Incoming tablet command: CAPTURE_REQUEST");
      this.callbacks.capture();
      return;
    }
    if (this.seen.has(m.requestId)) return;
    this.remember(m.requestId);
    if (m.type === "test-message")
      this.callbacks.log(`Peer test message: ${m.text}`);
    if (m.type === "status") this.callbacks.log(`Peer reports: ${m.state}`);
  }
  private remember(id: string) {
    this.seen.add(id);
    if (this.seen.size > 256)
      this.seen.delete(this.seen.values().next().value!);
  }
  private request(kind: "ping" | "command") {
    if (this.pending.size >= 16) throw new Error("Too many pending commands");
    const m =
      kind === "ping"
        ? message({ type: "ping" })
        : message({ type: "command", command: "CAPTURE_REQUEST" });
    this.pending.set(m.requestId, {
      kind,
      started: this.now(),
      timer: setTimeout(() => {
        this.pending.delete(m.requestId);
        this.callbacks.log(`${kind} timed out after 5 seconds`);
      }, 5000),
    });
    try {
      this.send(m);
    } catch (e) {
      clearTimeout(this.pending.get(m.requestId)?.timer);
      this.pending.delete(m.requestId);
      throw e;
    }
  }
  ping() {
    this.request("ping");
  }
  capture() {
    this.request("command");
  }
  test() {
    this.send(
      message({ type: "test-message", text: "Hello from PickNote S0" }),
    );
  }
  close() {
    for (const p of this.pending.values()) clearTimeout(p.timer);
    if (this.pending.size)
      this.callbacks.log("Pending commands cancelled: channel closed");
    this.pending.clear();
    this.seen.clear();
  }
}
