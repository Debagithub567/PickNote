import { it, expect, vi } from "vitest";
import { PeerCommands } from "./commands";
import { message, type AppMessage } from "@picknote/shared-types";
it("acknowledges capture once for duplicates and measures ping/command RTT", () => {
  let time = 0;
  const replies: AppMessage[] = [];
  const capture = vi.fn(),
    latency = vi.fn();
  const commands = new PeerCommands(
    (m) => replies.push(m),
    { capture, latency, log: () => {} },
    () => time,
  );
  const request = message({ type: "command", command: "CAPTURE_REQUEST" });
  commands.handle(request);
  commands.handle(request);
  expect(capture).toHaveBeenCalledTimes(1);
  expect(replies).toHaveLength(2);
  commands.ping();
  const ping = replies.at(-1)!;
  time = 12;
  commands.handle(message({ type: "pong", replyTo: ping.requestId }));
  expect(latency).toHaveBeenCalledWith(12, "ping");
  commands.capture();
  const cmd = replies.at(-1)!;
  time = 20;
  commands.handle(message({ type: "command-ack", replyTo: cmd.requestId }));
  expect(latency).toHaveBeenCalledWith(8, "command");
  commands.close();
});
it("bounds unanswered commands and reports timeouts", () => {
  vi.useFakeTimers();
  const log = vi.fn();
  const c = new PeerCommands(() => {}, {
    log,
    capture: () => {},
    latency: () => {},
  });
  for (let i = 0; i < 16; i++) c.ping();
  expect(() => c.ping()).toThrow("Too many");
  vi.advanceTimersByTime(5001);
  expect(log).toHaveBeenCalledTimes(16);
  c.close();
  vi.useRealTimers();
});
