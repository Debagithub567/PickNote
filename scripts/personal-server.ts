import { createServer } from "node:net";
import { chmodSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { startCombined } from "../experiments/combined-feasibility/server";
const path = resolve(".picknote-runtime/control.sock");
const app = await startCombined(true, true);
const control = createServer((socket) => {
  socket.setTimeout(2000, () => socket.destroy());
  let input = "";
  socket.on("data", (chunk) => {
    if (socket.writableEnded) return;
    input += chunk.toString();
    if (input.length > 64) {
      socket.destroy();
      return;
    }
    if (!input.includes("\n")) return;
    if (input === "status\n")
      socket.end(
        JSON.stringify({
          application: "PickNote",
          origin: app.origin,
          local: app.local,
          pid: process.pid,
        }) + "\n",
      );
    else if (input === "stop\n") {
      socket.end("stopping\n");
      void app.stop().then(() =>
        control.close(() => {
          try {
            unlinkSync(path);
          } catch {}
        }),
      );
    } else socket.destroy();
  });
});
control.maxConnections = 8;
try {
  unlinkSync(path);
} catch {}
control.listen(path, () => chmodSync(path, 0o600));

for (const name of ["SIGINT", "SIGTERM"] as const)
  process.once(name, () => control.close());
control.on("error", (error) => {
  console.error("PickNote local control unavailable: " + error.message);
  void app.stop().finally(() => {
    process.exitCode = 1;
  });
});
