import { spawn } from "node:child_process";
if (process.argv.length > 2) {
  console.error(
    "pnpm dev does not forward Vite flags. Use pnpm dev:lan for trusted HTTPS tablet testing, or set DEV_HOST explicitly.",
  );
  process.exit(1);
}
const children = ["@picknote/s0-signaling", "@picknote/s0-web"].map((name) =>
  spawn("pnpm", ["--filter", name, "dev"], {
    stdio: "inherit",
    env: process.env,
  }),
);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill("SIGTERM"));
  process.exitCode = code;
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
children.forEach((child) => child.on("exit", (code) => stop(code ?? 1)));
