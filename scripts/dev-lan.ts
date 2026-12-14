import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { get } from "node:https";
import { readFileSync } from "node:fs";
import { X509Certificate } from "node:crypto";
import { resolveLanConfig } from "./lan-config";
import { ensureLanCertificates } from "./lan-certificates";

async function available(host: string, port: number) {
  await new Promise<void>((resolve, reject) => {
    const server = createServer();
    server.once("error", () =>
      reject(
        new Error(
          `${host}:${port} is occupied or unavailable. Stop the existing S0 terminal with Ctrl+C before pnpm dev:lan.`,
        ),
      ),
    );
    server.listen(port, host, () =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  });
}
async function main() {
  if (process.argv.length > 2)
    throw new Error(
      "Use LAN_HOST, LAN_INTERFACE or LAN_PORT environment settings; dev:lan takes no command-line flags.",
    );
  const config = resolveLanConfig();
  await available("127.0.0.1", config.signalPort);
  await available(config.address, config.port);
  const tls = ensureLanCertificates(config.address);
  const env = {
    ...process.env,
    DEV_HOST: config.address,
    WEB_PORT: String(config.port),
    SIGNAL_PORT: String(config.signalPort),
    CERT_FILE: tls.cert,
    KEY_FILE: tls.key,
    PAIRING_BASE_URL: config.origin,
    VITE_PAIRING_BASE_URL: config.origin,
    ALLOWED_ORIGINS: [
      config.origin,
      `https://localhost:${config.port}`,
      ...(process.env.ALLOWED_ORIGINS?.split(",") ?? []),
    ].join(","),
  };
  console.log(
    `PickNote S0 physical-device mode\nDesktop host URL: ${config.origin}/\nTablet URL:       ${config.origin}/ (scan the session QR after creating a session)\nSignaling:        ${config.origin.replace("https:", "wss:")}/signal\nHTTPS: enabled; certificate validation remains required\nApp listener: ${config.address}:${config.port} (selected private LAN interface only)\nInternal signaling: 127.0.0.1:${config.signalPort}\nPublic CA certificate to install on Mac and Samsung: ${tls.ca}\nCA SHA-256 fingerprint: ${new X509Certificate(readFileSync(tls.ca)).fingerprint256}\nOnly share the public CA certificate; never share *key.pem. No trust settings have been changed.\nSee docs/milestones/S0-PHYSICAL-CHECKLIST.md for Samsung certificate installation.\n`,
  );
  const child = spawn(process.execPath, ["scripts/dev.mjs"], {
    stdio: "inherit",
    env,
  });
  let stopping = false;
  let startupFailed = false;
  const stop = () => {
    stopping = true;
    child.kill("SIGTERM");
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  child.once("exit", (code) => {
    clearInterval(check);
    process.exitCode = startupFailed ? 1 : stopping ? 0 : (code ?? 1);
  });
  let checking = false,
    attempts = 0;
  const check = setInterval(() => {
    if (checking || stopping) return;
    checking = true;
    const req = get(
      `${config.origin}/api/config`,
      { ca: readFileSync(tls.ca), timeout: 2000 },
      (res) => {
        let data = "";
        res.on("data", (part) => (data += part));
        res.on("end", () => {
          checking = false;
          try {
            if (
              res.statusCode !== 200 ||
              JSON.parse(data).pairingBaseUrl !== config.origin
            )
              throw new Error();
            console.log(
              `READY: validated HTTPS and app/signaling configuration at ${config.origin}/`,
            );
            clearInterval(check);
          } catch {
            failed();
          }
        });
      },
    );
    const failed = () => {
      checking = false;
      if (++attempts >= 20) {
        clearInterval(check);
        console.error(
          "Startup HTTPS/configuration check failed; services are stopping. Check certificates and ports.",
        );
        startupFailed = true;
        child.kill("SIGTERM");
        process.exitCode = 1;
      }
    };
    req.once("timeout", () => req.destroy(new Error("HTTPS check timed out")));
    req.once("error", failed);
  }, 500);
}
main().catch((error) => {
  console.error(`Cannot start S0 LAN: ${error.message}`);
  process.exitCode = 1;
});
