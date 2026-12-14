import { get } from "node:https";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import {
  message,
  signalServerSchema,
  type SignalServer,
} from "@picknote/shared-types";
import { pairingURL } from "../../../../packages/connection/src/endpoints";
import { resolveLanConfig } from "../../../../scripts/lan-config";
const { origin } = resolveLanConfig();
const ca = readFileSync(resolve(process.env.CA_FILE ?? ".certs/rootCA.crt"));
const opened: WebSocket[] = [];
async function socket() {
  const ws = new WebSocket(`${origin.replace("https:", "wss:")}/signal`, {
    ca,
    origin,
  });
  opened.push(ws);
  const queue: SignalServer[] = [];
  ws.on("message", (data) =>
    queue.push(signalServerSchema.parse(JSON.parse(data.toString()))),
  );
  ws.on("error", () => {});
  await new Promise<void>((r, j) => {
    const timer = setTimeout(() => j(new Error("WSS open timed out")), 5000);
    ws.once("open", () => {
      clearTimeout(timer);
      r();
    });
    ws.once("error", (e) => {
      clearTimeout(timer);
      j(e);
    });
  });
  return {
    send: (body: object) =>
      ws.send(JSON.stringify(message(body as { type: string }))),
    async take<T extends SignalServer["type"]>(
      type: T,
    ): Promise<Extract<SignalServer, { type: T }>> {
      for (let i = 0; i < 100; i++) {
        const index = queue.findIndex((m) => m.type === type);
        if (index >= 0)
          return queue.splice(index, 1)[0] as Extract<
            SignalServer,
            { type: T }
          >;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error(`Expected WSS message ${type}`);
    },
  };
}
try {
  const config = await new Promise<{ pairingBaseUrl: string }>((r, j) => {
    const req = get(`${origin}/api/config`, { ca, timeout: 5000 }, (res) => {
      let body = "";
      res.on("data", (b) => (body += b));
      res.on("end", () => {
        try {
          assert.equal(res.statusCode, 200);
          r(JSON.parse(body));
        } catch (e) {
          j(e);
        }
      });
    });
    req.on("error", j);
    req.on("timeout", () => req.destroy(new Error("HTTPS request timed out")));
  });
  assert.equal(config.pairingBaseUrl, origin);
  const host = await socket(),
    tablet = await socket(),
    stranger = await socket();
  host.send({ type: "session-create" });
  const session = await host.take("session-created");
  assert.notEqual(session.token, session.secret);
  const link = new URL(
    pairingURL(config.pairingBaseUrl, session.sessionId, session.token, true),
  );
  assert.equal(link.origin, origin);
  assert.equal(link.protocol, "https:");
  assert.equal(link.search, "");
  stranger.send({
    type: "join",
    sessionId: session.sessionId,
    token: "0".repeat(64),
    name: "Unauthorized",
  });
  assert.equal((await stranger.take("error")).code, "join-unavailable");
  tablet.send({
    type: "join",
    sessionId: session.sessionId,
    token: session.token,
    name: "LAN transport check",
  });
  await tablet.take("waiting");
  const pending = await host.take("join-pending");
  tablet.send({ type: "offer", sdp: "not authorized" });
  assert.equal((await tablet.take("error")).code, "not-authorized");
  host.send({ type: "approve", joinId: pending.joinId });
  await host.take("approved");
  await tablet.take("approved");
  host.send({ type: "offer", sdp: "S0 WSS routing check (not real SDP)" });
  assert.equal(
    (await tablet.take("offer")).sdp,
    "S0 WSS routing check (not real SDP)",
  );
  tablet.send({ type: "answer", sdp: "S0 WSS answer routing check" });
  await host.take("answer");
  host.send({ type: "terminate" });
  await tablet.take("ended");
  console.log(
    `PASS: certificate-validated HTTPS and WSS at ${origin}; canonical HTTPS pairing URL; session creation, unauthorized rejection, approval gating, bidirectional signaling and termination. No certificate bypass and no pairing secrets logged. Physical tablet and browser TLS trust still require manual checks.`,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
} finally {
  for (const ws of opened) ws.close();
}
