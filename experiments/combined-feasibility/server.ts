import {
  createServer as httpServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createServer as httpsServer } from "node:https";
import { readFileSync, createReadStream, statSync } from "node:fs";
import { resolve, extname } from "node:path";
import { X509Certificate } from "node:crypto";
import { createServer as viteServer } from "vite";
import { createSignalingServer } from "../S0-connectivity/signaling/src/server";
import { resolveLanConfig } from "../../scripts/lan-config";
import { ensureLanCertificates } from "../../scripts/lan-certificates";
export async function startCombined(lan = false, built = false) {
  const port = 5190,
    config = lan
      ? resolveLanConfig({
          ...process.env,
          LAN_PORT: String(port),
          SIGNAL_PORT: "8790",
        })
      : undefined;
  const origin = config?.origin ?? `http://localhost:${port}`,
    local = `${lan ? "https" : "http"}://localhost:${port}`,
    addresses = ["127.0.0.1", ...(config ? [config.address] : [])],
    tls = config ? ensureLanCertificates(config.address) : undefined;
  const signaling = createSignalingServer({
    pairingBaseUrl: origin,
    origins: [origin, local],
    ttlMs: process.env.COMBINED_TEST_TTL
      ? Number(process.env.COMBINED_TEST_TTL)
      : undefined,
  });
  const root = resolve("experiments/combined-feasibility");
  const vite = built
    ? undefined
    : await viteServer({
        root,
        configFile: false,
        define: { __COMBINED_LOCAL_TEST__: JSON.stringify(!lan) },
        server: { middlewareMode: true, hmr: false },
        appType: "spa",
      });
  const allowedHosts = new Set([
    `localhost:${port}`,
    ...(config ? [`${config.address}:${port}`] : []),
  ]);
  function handler(req: IncomingMessage, res: ServerResponse) {
    if (!allowedHosts.has(req.headers.host ?? "")) {
      res.writeHead(403).end("Unexpected host");
      return;
    }
    if (req.url === "/api/config" || req.url === "/health") {
      signaling.http.emit("request", req, res);
      return;
    }
    if (vite) {
      vite.middlewares(req, res);
      return;
    }
    if (req.method !== "GET") {
      res.writeHead(405).end();
      return;
    }
    const path = new URL(req.url ?? "/", local).pathname,
      file = resolve(root, "dist", path === "/" ? "index.html" : "." + path),
      dist = resolve(root, "dist");
    if (!file.startsWith(dist + "/")) {
      res.writeHead(403).end();
      return;
    }
    try {
      const stat = statSync(file);
      if (!stat.isFile()) throw Error();
      const mime: Record<string, string> = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
      };
      res.writeHead(200, {
        "content-type": mime[extname(file)] ?? "application/octet-stream",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404).end("Not found");
    }
  }
  const servers = addresses.map(() =>
    tls
      ? httpsServer(
          { cert: readFileSync(tls.cert), key: readFileSync(tls.key) },
          handler,
        )
      : httpServer(handler),
  );
  const stop = async () => {
    for (const s of servers) s.closeAllConnections();
    await signaling.close();
    await Promise.all(
      servers.map(
        (s) =>
          new Promise<void>((r) => {
            if (!s.listening) return r();
            s.close(() => r());
          }),
      ),
    );
    await vite?.close();
  };
  try {
    for (let i = 0; i < servers.length; i++) {
      const s = servers[i];
      s.maxConnections = 128;
      s.requestTimeout = 10000;
      s.on("upgrade", (req, socket, head) => {
        if (!allowedHosts.has(req.headers.host ?? "")) {
          socket.destroy();
          return;
        }
        signaling.http.emit("upgrade", req, socket, head);
      });
      await new Promise<void>((r, j) => {
        s.once("error", j);
        s.listen(port, addresses[i], () => r());
      });
    }
  } catch (e) {
    await stop();
    throw Error(
      `Combined port ${port} unavailable; existing services were not stopped. ${String(e)}`,
    );
  }
  console.log(
    `PickNote combined feasibility READY\nLaptop host: ${local}/\nTablet base: ${origin}/ (scan session QR, then request to join and approve on laptop)\nSignaling: same HTTPS app listener /signal; no image bytes, no extra TCP port\nApp listeners: ${addresses.map((a) => a + ":" + port).join(", ")}\nExtension: experiments/combined-feasibility/dist-extension\n${tls ? `Existing CA: ${tls.ca}\nCA SHA-256: ${new X509Certificate(readFileSync(tls.ca)).fingerprint256}\nTrust this public CA on both devices using the existing S0 procedure. Certificate checks remain enabled.` : "Local automation mode only; use pnpm dev:combined:lan for physical devices."}`,
  );
  for (const name of ["SIGINT", "SIGTERM"] as const)
    process.once(name, () => {
      void stop();
    });
  return { stop, origin, local };
}
