import { afterEach, describe, it, expect, vi } from "vitest";
import { WebSocket } from "ws";
import { message, type SignalServer } from "@picknote/shared-types";
import { createSignalingServer, type ServerOptions } from "./server";
const resources: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of resources.splice(0).reverse()) await close();
});
async function setup(options: ServerOptions = {}) {
  const service = createSignalingServer(options);
  resources.push(() => service.close());
  await new Promise<void>((r, j) => {
    service.http.once("error", j);
    service.http.listen(0, "127.0.0.1", r);
  });
  const address = service.http.address() as { port: number };
  async function client() {
    const ws = new WebSocket(`ws://127.0.0.1:${address.port}/signal`, {
      origin: "http://localhost:5173",
    });
    const queue: SignalServer[] = [];
    ws.on("message", (v) => queue.push(JSON.parse(v.toString())));
    await new Promise<void>((r, j) => {
      ws.once("open", () => r());
      ws.once("error", j);
    });
    return {
      ws,
      send: (body: object) =>
        ws.send(JSON.stringify(message(body as { type: string }))),
      async take(type: SignalServer["type"]) {
        for (let i = 0; i < 200; i++) {
          const index = queue.findIndex((m) => m.type === type);
          if (index >= 0) return queue.splice(index, 1)[0] as any;
          await new Promise((r) => setTimeout(r, 5));
        }
        throw new Error(`Missing ${type}; got ${queue.map((m) => m.type)}`);
      },
    };
  }
  return { service, client };
}
describe("signaling authorization and lifecycle", () => {
  it("creates random tokens, rejects invalid joins and gates routing on approval", async () => {
    const { client } = await setup();
    const host = await client(),
      tablet = await client(),
      stranger = await client();
    host.send({ type: "session-create" });
    const created = await host.take("session-created");
    expect(created.token).toMatch(/^[a-f0-9]{64}$/);
    expect(created.secret).not.toBe(created.token);
    stranger.send({
      type: "join",
      sessionId: created.sessionId,
      token: "0".repeat(64),
      name: "Intruder",
    });
    expect((await stranger.take("error")).code).toBe("join-unavailable");
    tablet.send({
      type: "join",
      sessionId: created.sessionId,
      token: created.token,
      name: "Tablet",
    });
    await tablet.take("waiting");
    const pending = await host.take("join-pending");
    tablet.send({ type: "offer", sdp: "not allowed" });
    expect((await tablet.take("error")).code).toBe("not-authorized");
    host.send({ type: "approve", joinId: pending.joinId });
    await tablet.take("approved");
    await host.take("approved");
    host.send({ type: "offer", sdp: "offer" });
    expect((await tablet.take("offer")).sdp).toBe("offer");
    tablet.send({ type: "answer", sdp: "answer" });
    await host.take("answer");
    tablet.send({ type: "offer", sdp: "bad" });
    expect((await tablet.take("error")).code).toBe("wrong-role");
    stranger.send({
      type: "join",
      sessionId: created.sessionId,
      token: created.token,
      name: "Second",
    });
    expect((await stranger.take("error")).code).toBe("join-unavailable");
  });
  it("rejects pending joins and isolates sessions", async () => {
    const { client } = await setup();
    const h = await client(),
      t = await client(),
      h2 = await client();
    h.send({ type: "session-create" });
    h2.send({ type: "session-create" });
    const s = await h.take("session-created"),
      s2 = await h2.take("session-created");
    expect(s.token).not.toBe(s2.token);
    t.send({ type: "join", sessionId: s.sessionId, token: s.token, name: "T" });
    const p = await h.take("join-pending");
    h2.send({ type: "approve", joinId: p.joinId });
    expect((await h2.take("error")).code).toBe("not-authorized");
    h.send({ type: "reject", joinId: p.joinId });
    await t.take("rejected");
    t.send({
      type: "join",
      sessionId: s2.sessionId,
      token: s.token,
      name: "T",
    });
    expect((await t.take("error")).code).toBe("join-unavailable");
  });
  it("expires tokens and cleans up disconnected participants", async () => {
    let time = 1000;
    const { client, service } = await setup({
      now: () => time,
      ttlMs: 100,
      graceMs: 50,
    });
    const h = await client();
    h.send({ type: "session-create" });
    const s = await h.take("session-created");
    time += 101;
    service.sweep();
    expect((await h.take("ended")).reason).toBe("expired");
    expect(service.sessions.size).toBe(0);
    const t = await client();
    t.send({ type: "join", sessionId: s.sessionId, token: s.token, name: "T" });
    expect((await t.take("error")).code).toBe("join-unavailable");
    h.send({ type: "session-create" });
    await h.take("session-created");
    h.ws.close();
    await new Promise((r) => h.ws.once("close", r));
    await vi.waitFor(() =>
      expect([...service.sessions.values()][0]?.host.offlineAt).toBeDefined(),
    );
    time += 51;
    service.sweep();
    expect(service.sessions.size).toBe(0);
  });
  it("deduplicates requests, validates JSON, resumes with separate secret, terminates", async () => {
    const { client } = await setup();
    const h = await client();
    const m = message({ type: "session-create" });
    h.ws.send(JSON.stringify(m));
    h.ws.send(JSON.stringify(m));
    const s = await h.take("session-created");
    h.ws.send("{broken");
    expect((await h.take("error")).code).toBe("invalid-message");
    h.ws.close();
    await new Promise((r) => h.ws.once("close", r));
    const resumed = await client();
    resumed.send({ type: "resume", sessionId: s.sessionId, secret: s.token });
    expect((await resumed.take("error")).code).toBe("resume-unavailable");
    resumed.send({ type: "resume", sessionId: s.sessionId, secret: s.secret });
    await resumed.take("resumed");
    resumed.send({ type: "terminate" });
    expect((await resumed.take("ended")).reason).toBe("terminated");
  });
  it("bounds rate and rejects binary signaling", async () => {
    const { client } = await setup({ rateLimit: 2 });
    const a = await client();
    const closed = new Promise<number>((r) => a.ws.once("close", r));
    for (let i = 0; i < 3; i++) a.send({ type: "ping" });
    expect(await closed).toBe(1008);
    const b = await client();
    const closed2 = new Promise<number>((r) => b.ws.once("close", r));
    b.ws.send(Buffer.from([1]));
    expect(await closed2).toBe(1008);
  });
});
it("expires pending approvals and rejects foreign WebSocket origins", async () => {
  let time = 1000;
  const { client, service } = await setup({ now: () => time, pendingMs: 100 });
  const h = await client(),
    t = await client();
  h.send({ type: "session-create" });
  const s = await h.take("session-created");
  t.send({ type: "join", sessionId: s.sessionId, token: s.token, name: "T" });
  await h.take("join-pending");
  time += 101;
  service.sweep();
  await t.take("rejected");
  const address = service.http.address() as { port: number };
  const foreign = new WebSocket(`ws://127.0.0.1:${address.port}/signal`, {
    origin: "https://untrusted.invalid",
  });
  const error = await new Promise<Error>((resolve) =>
    foreign.once("error", resolve),
  );
  expect(error.message).toContain("403");
  foreign.terminate();
});
it("closes oversized signaling messages without accepting payloads", async () => {
  const { client } = await setup();
  const c = await client();
  const closed = new Promise<number>((resolve) => c.ws.once("close", resolve));
  c.ws.send("x".repeat(65537));
  expect(await closed).toBe(1009);
});
it("publishes the canonical HTTPS pairing origin, including its proxy/custom port", async () => {
  const { service } = await setup({
    pairingBaseUrl: "https://192.168.7.4:5443",
  });
  const address = service.http.address() as { port: number };
  const config = await (
    await fetch(`http://127.0.0.1:${address.port}/api/config`)
  ).json();
  expect(config.pairingBaseUrl).toBe("https://192.168.7.4:5443");
});
