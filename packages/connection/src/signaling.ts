import {
  message,
  signalServerSchema,
  type SignalServer,
  type SignalClient,
} from "@picknote/shared-types";
export class SignalLink {
  socket?: WebSocket;
  private stopped = false;
  private attempts = 0;
  private retry?: ReturnType<typeof setTimeout>;
  private opening?: ReturnType<typeof setTimeout>;
  private heartbeat?: ReturnType<typeof setInterval>;
  private lastPong = 0;
  constructor(
    private readonly onMessage: (m: SignalServer) => void,
    private readonly onStatus: (status: string) => void,
  ) {}
  connect() {
    if (this.socket && this.socket.readyState < 2) return;
    this.stopped = false;
    this.attempts = 0;
    clearTimeout(this.retry);
    this.open();
  }
  private open() {
    if (this.stopped) return;
    const url = new URL("/signal", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(url);
    this.socket = ws;
    this.opening = setTimeout(() => {
      if (ws.readyState === WebSocket.CONNECTING) ws.close();
    }, 5000);
    this.onStatus("connecting");
    ws.onopen = () => {
      clearTimeout(this.opening);
      this.lastPong = Date.now();
      this.onStatus("online");
      this.heartbeat = setInterval(() => {
        if (Date.now() - this.lastPong > 12_000) {
          ws.close();
          return;
        }
        try {
          this.send(message({ type: "ping" }));
        } catch {
          /* close handler recovers */
        }
      }, 5000);
    };
    ws.onclose = () => {
      clearTimeout(this.opening);
      clearInterval(this.heartbeat);
      if (this.stopped) return;
      this.onStatus("offline");
      if (this.attempts >= 3) {
        this.onStatus("offline (retry limit; reconnect manually)");
        return;
      }
      const delay = 500 * 2 ** this.attempts++;
      this.retry = setTimeout(() => this.open(), delay);
    };
    ws.onerror = () => this.onStatus("error");
    ws.onmessage = (e) => {
      try {
        const m = signalServerSchema.parse(JSON.parse(e.data));
        if (m.type === "pong") this.lastPong = Date.now();
        else this.onMessage(m);
      } catch {
        this.onStatus("invalid server message");
      }
    };
  }
  send(m: SignalClient) {
    if (this.socket?.readyState !== WebSocket.OPEN)
      throw new Error("Signaling is offline");
    this.socket.send(JSON.stringify(m));
  }
  interrupt() {
    this.socket?.close();
  }
  close() {
    this.stopped = true;
    clearTimeout(this.opening);
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.socket?.close();
  }
  get online() {
    return this.socket?.readyState === WebSocket.OPEN;
  }
}
