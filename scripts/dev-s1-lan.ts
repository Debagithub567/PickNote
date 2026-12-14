import { spawn } from "node:child_process";
import { resolveLanConfig } from "./lan-config";
import { ensureLanCertificates } from "./lan-certificates";
const config = resolveLanConfig({
  ...process.env,
  LAN_PORT: process.env.S1_PORT ?? "5174",
});
const tls = ensureLanCertificates(config.address);
console.log(
  `PickNote S1 tablet HTTPS URL: ${config.origin}/\nUses existing local CA: ${tls.ca}\nS0 services are independent. Wait for Vite ready before opening. Trust this CA using the existing S0 instructions.`,
);
const args = process.argv.includes("--preview")
  ? [
      "preview",
      "--host",
      config.address,
      "--port",
      String(config.port),
      "--strictPort",
    ]
  : ["dev"];
const child = spawn("pnpm", ["--filter", "@picknote/s1-handwriting", ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    DEV_HOST: config.address,
    S1_PORT: String(config.port),
    CERT_FILE: tls.cert,
    KEY_FILE: tls.key,
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
