import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import {
  message,
  signalClientSchema,
  type SignalClient,
  type SignalServer,
} from "@picknote/shared-types";
export const lanAddresses = () =>
  Object.values(networkInterfaces()).flatMap((a) =>
    (a ?? [])
      .filter((a) => a.family === "IPv4" && !a.internal)
      .map((a) => a.address),
  );
type Client = {
  ws: WebSocket;
  session?: Session;
  role?: "host" | "tablet";
  pending?: Session;
  seen: Set<string>;
  count: number;
  window: number;
  alive: boolean;
};
type Participant = { client?: Client; secret: string; offlineAt?: number };
type Session = {
  id: string;
  token: string;
  expiresAt: number;
  host: Participant;
  tablet?: Participant;
  pending?: { client: Client; id: string; name: string; at: number };
};
export type ServerOptions = {
  pairingBaseUrl?: string;
  ttlMs?: number;
  graceMs?: number;
  pendingMs?: number;
  now?: () => number;
  origins?: string[];
  iceServers?: RTCIceServer[];
  rateLimit?: number;
};
export function createSignalingServer(options: ServerOptions = {}) {
  const now = options.now ?? Date.now,
    ttl = options.ttlMs ?? 600_000,
    grace = options.graceMs ?? 30_000,
    pendingMs = options.pendingMs ?? 30_000;
  const sessions = new Map<string, Session>(),
    clients = new Set<Client>(),
    ipCounts = new Map<string, number>();
  const origins = new Set(
    options.origins ??
      ["localhost", "127.0.0.1", ...lanAddresses()].flatMap((host) => [
        `http://${host}:5173`,
        `https://${host}:5173`,
      ]),
  );
  const http = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/health") {
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.url === "/api/config") {
      res.end(
        JSON.stringify({
          lanAddresses: lanAddresses(),
          pairingBaseUrl: options.pairingBaseUrl ?? null,
          iceServers: options.iceServers ?? [],
        }),
      );
      return;
    }
    res.writeHead(404).end("{}");
  });
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
    perMessageDeflate: false,
  });
  http.on("upgrade", (req, socket, head) => {
    const ip = req.socket.remoteAddress ?? "unknown";
    if (
      req.url !== "/signal" ||
      !req.headers.origin ||
      !origins.has(req.headers.origin) ||
      clients.size >= 128 ||
      (ipCounts.get(ip) ?? 0) >= 16
    ) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ipCounts.set(ip, (ipCounts.get(ip) ?? 0) + 1);
      ws.once("close", () => {
        const n = (ipCounts.get(ip) ?? 1) - 1;
        if (n) ipCounts.set(ip, n);
        else ipCounts.delete(ip);
      });
      wss.emit("connection", ws);
    });
  });
  function send(c: Client | undefined, m: SignalServer) {
    if (c?.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(m));
  }
  function error(c: Client, requestId: string, code: string) {
    send(c, { v: 1, requestId, type: "error", code, message: code });
  }
  function peer(c: Client) {
    return c.role === "host"
      ? c.session?.tablet?.client
      : c.session?.host.client;
  }
  function clearPending(s: Session) {
    if (s.pending) {
      s.pending.client.pending = undefined;
      s.pending = undefined;
    }
  }
  function end(s: Session, reason: "expired" | "terminated" | "abandoned") {
    for (const c of [s.host.client, s.tablet?.client, s.pending?.client])
      if (c) {
        send(c, message({ type: "ended", reason }));
        c.session = undefined;
        c.role = undefined;
        c.pending = undefined;
      }
    sessions.delete(s.id);
    clearPending(s);
  }
  function sweep() {
    for (const s of sessions.values()) {
      if (s.expiresAt <= now()) {
        end(s, "expired");
        continue;
      }
      if (
        [s.host, s.tablet].some(
          (p) => p?.offlineAt !== undefined && now() - p.offlineAt >= grace,
        )
      ) {
        end(s, "abandoned");
        continue;
      }
      if (s.pending && now() - s.pending.at >= pendingMs) {
        send(s.pending.client, message({ type: "rejected" }));
        clearPending(s);
      }
    }
  }
  const secret = () => randomBytes(32).toString("hex");
  const equal = (a: string, b: string) =>
    timingSafeEqual(Buffer.from(a), Buffer.from(b));
  function handle(c: Client, m: SignalClient) {
    sweep();
    if (c.seen.has(m.requestId)) return;
    c.seen.add(m.requestId);
    if (c.seen.size > 256) c.seen.delete(c.seen.values().next().value!);
    if (m.type === "ping") {
      send(c, { v: 1, requestId: m.requestId, type: "pong" });
      return;
    }
    if (m.type === "session-create") {
      if (c.session || c.pending)
        return error(c, m.requestId, "already-attached");
      if (sessions.size >= 64) return error(c, m.requestId, "capacity");
      const s: Session = {
        id: randomUUID(),
        token: secret(),
        expiresAt: now() + ttl,
        host: { client: c, secret: secret() },
      };
      sessions.set(s.id, s);
      c.session = s;
      c.role = "host";
      send(c, {
        v: 1,
        requestId: m.requestId,
        type: "session-created",
        sessionId: s.id,
        token: s.token,
        secret: s.host.secret,
        expiresAt: s.expiresAt,
      });
      return;
    }
    if (m.type === "join") {
      if (c.session || c.pending)
        return error(c, m.requestId, "already-attached");
      const s = sessions.get(m.sessionId);
      if (
        !s ||
        !equal(s.token, m.token) ||
        s.tablet ||
        s.pending ||
        !s.host.client
      )
        return error(c, m.requestId, "join-unavailable");
      s.pending = { client: c, id: randomUUID(), name: m.name, at: now() };
      c.pending = s;
      send(c, { v: 1, requestId: m.requestId, type: "waiting" });
      send(
        s.host.client,
        message({ type: "join-pending", joinId: s.pending.id, name: m.name }),
      );
      return;
    }
    if (m.type === "resume") {
      if (c.session || c.pending)
        return error(c, m.requestId, "already-attached");
      const s = sessions.get(m.sessionId);
      if (!s) return error(c, m.requestId, "resume-unavailable");
      const role = equal(s.host.secret, m.secret)
        ? "host"
        : s.tablet && equal(s.tablet.secret, m.secret)
          ? "tablet"
          : undefined;
      if (!role) return error(c, m.requestId, "resume-unavailable");
      const p = role === "host" ? s.host : s.tablet!;
      // A live participant must disconnect before its secret can replace the connection.
      if (p.client) return error(c, m.requestId, "participant-online");
      p.client = c;
      p.offlineAt = undefined;
      c.session = s;
      c.role = role;
      send(c, {
        v: 1,
        requestId: m.requestId,
        type: "resumed",
        role,
        peerOnline: !!peer(c),
        expiresAt: s.expiresAt,
      });
      send(peer(c), message({ type: "peer-status", online: true }));
      return;
    }
    const s = c.session;
    if (!s || !c.role) return error(c, m.requestId, "not-authorized");
    if (m.type === "approve" || m.type === "reject") {
      if (c.role !== "host" || !s.pending || s.pending.id !== m.joinId)
        return error(c, m.requestId, "not-authorized");
      const pending = s.pending;
      clearPending(s);
      if (m.type === "reject") {
        send(pending.client, {
          v: 1,
          requestId: m.requestId,
          type: "rejected",
        });
        return;
      }
      s.tablet = { client: pending.client, secret: secret() };
      pending.client.session = s;
      pending.client.role = "tablet";
      for (const role of ["host", "tablet"] as const) {
        const p = role === "host" ? s.host : s.tablet;
        send(
          p.client,
          message({
            type: "approved",
            sessionId: s.id,
            secret: p.secret,
            role,
            expiresAt: s.expiresAt,
          }),
        );
      }
      return;
    }
    if (m.type === "terminate") {
      end(s, "terminated");
      return;
    }
    if (!s.tablet) return error(c, m.requestId, "peer-not-approved");
    if (
      (m.type === "offer" && c.role !== "host") ||
      (m.type === "answer" && c.role !== "tablet")
    )
      return error(c, m.requestId, "wrong-role");
    const target = peer(c);
    if (!target) return error(c, m.requestId, "peer-offline");
    send(target, m);
  }
  wss.on("connection", (ws: WebSocket) => {
    const c: Client = {
      ws,
      seen: new Set(),
      count: 0,
      window: now(),
      alive: true,
    };
    clients.add(c);
    ws.on("pong", () => (c.alive = true));
    ws.on("error", () => {
      /* no payload or token logging */
    });
    ws.on("message", (data, binary) => {
      if (now() - c.window >= 10_000) {
        c.window = now();
        c.count = 0;
      }
      if (++c.count > (options.rateLimit ?? 120)) {
        ws.close(1008, "rate limit");
        return;
      }
      if (binary) {
        ws.close(1008, "JSON only");
        return;
      }
      try {
        const result = signalClientSchema.safeParse(
          JSON.parse(data.toString()),
        );
        if (!result.success) {
          error(c, randomUUID(), "invalid-message");
          return;
        }
        handle(c, result.data);
      } catch {
        error(c, randomUUID(), "invalid-message");
      }
    });
    ws.on("close", () => {
      clients.delete(c);
      if (c.pending) {
        const s = c.pending;
        clearPending(s);
        send(s.host.client, message({ type: "peer-status", online: false }));
      }
      if (c.session && c.role) {
        const p = c.role === "host" ? c.session.host : c.session.tablet!;
        p.client = undefined;
        p.offlineAt = now();
        send(peer(c), message({ type: "peer-status", online: false }));
      }
    });
  });
  const cleanup = setInterval(sweep, 1000);
  cleanup.unref();
  const heartbeat = setInterval(() => {
    for (const c of clients) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }, 10_000);
  heartbeat.unref();
  return {
    http,
    wss,
    sweep,
    sessions,
    async close() {
      clearInterval(cleanup);
      clearInterval(heartbeat);
      for (const c of clients) c.ws.terminate();
      await new Promise<void>((r) => wss.close(() => r()));
      if (http.listening)
        await new Promise<void>((r, j) => http.close((e) => (e ? j(e) : r())));
    },
  };
}
