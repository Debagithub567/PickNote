import { afterEach, it, expect, vi } from "vitest";
import { SignalLink } from "./signaling";
class Socket {
  static OPEN = 1;
  static instances: Socket[] = [];
  readyState = 0;
  onopen?: () => void;
  onclose?: () => void;
  onerror?: () => void;
  onmessage?: unknown;
  constructor(public url: string) {
    Socket.instances.push(this);
  }
  send() {}
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Socket.instances = [];
});
it("bounds automatic socket retries and allows explicit manual reconnect", () => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("location", {
    href: "https://example.test/",
    protocol: "https:",
  });
  const status = vi.fn();
  const link = new SignalLink(() => {}, status);
  link.connect();
  expect(String(Socket.instances[0].url)).toBe("wss://example.test/signal");
  for (let i = 0; i < 4; i++) {
    Socket.instances.at(-1)!.close();
    vi.advanceTimersByTime(4000);
  }
  expect(Socket.instances).toHaveLength(4);
  expect(status).toHaveBeenCalledWith(
    "offline (retry limit; reconnect manually)",
  );
  vi.advanceTimersByTime(60_000);
  expect(Socket.instances).toHaveLength(4);
  link.connect();
  expect(Socket.instances).toHaveLength(5);
  link.close();
  vi.advanceTimersByTime(10_000);
  expect(Socket.instances).toHaveLength(5);
});
