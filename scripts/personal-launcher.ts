import { connect } from "node:net";
import { get } from "node:https";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  readFileSync,
  writeFileSync,
  statSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { resolveLanConfig } from "./lan-config";
const runtime = resolve(".picknote-runtime"),
  lock = resolve(runtime, "start.lock"),
  socketPath = resolve(runtime, "control.sock");
mkdirSync(runtime, { recursive: true, mode: 0o700 });
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function command(value: "status" | "stop"): Promise<string> {
  return new Promise((resolve, reject) => {
    const s = connect(socketPath);
    let text = "";
    s.setTimeout(2000, () => s.destroy(Error("PickNote control timed out")));
    s.on("connect", () => s.write(value + "\n"));
    s.on("data", (chunk) => {
      text += chunk.toString();
      if (text.length > 4096) s.destroy(Error("Invalid control reply"));
    });
    s.on("end", () => resolve(text));
    s.on("error", reject);
  });
}
async function status() {
  try {
    const s = JSON.parse(await command("status"));
    return s.application === "PickNote" ? s : undefined;
  } catch {
    return undefined;
  }
}
async function health() {
  return new Promise<any>((resolve, reject) => {
    const ca = readFileSync(process.env.CA_FILE ?? ".certs/rootCA.crt");
    const req = get(
      "https://localhost:5190/api/config",
      { ca, timeout: 2000 },
      (res) => {
        let text = "";
        res.on("data", (chunk) => {
          text += chunk.toString();
          if (text.length > 4096) req.destroy(Error("Invalid configuration"));
        });
        res.on("end", () => {
          try {
            if (res.statusCode !== 200) throw Error("App not ready");
            resolve(JSON.parse(text));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(Error("Health check timed out")));
    req.on("error", reject);
  });
}
async function acquire() {
  for (let i = 0; i < 100; i++) {
    try {
      mkdirSync(lock);
      writeFileSync(resolve(lock, "owner"), String(process.pid), {
        mode: 0o600,
      });
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      let alive = true;
      try {
        const pid = Number(readFileSync(resolve(lock, "owner"), "utf8"));
        if (!Number.isInteger(pid) || pid < 1) throw Error();
        process.kill(pid, 0);
      } catch {
        alive = false;
      }
      let modified: number;
      try {
        modified = statSync(lock).mtimeMs;
      } catch {
        continue;
      }
      if (!alive && Date.now() - modified > 3000) {
        rmSync(lock, { recursive: true });
        continue;
      }
      await delay(200);
    }
  }
  throw Error("Another PickNote launcher is busy. Try again shortly.");
}
async function stop() {
  if (!(await status())) {
    console.log(
      "No launcher-managed PickNote server. If a manual terminal is running PickNote, press Control-C there.",
    );
    return false;
  }
  await command("stop");
  for (let i = 0; i < 60; i++) {
    if (!(await status())) return true;
    await delay(100);
  }
  throw Error("Server is still stopping; do not start a second process.");
}
function openHost() {
  if (process.env.PICKNOTE_NO_OPEN === "1") return;
  const args = existsSync("/Applications/Brave Browser.app")
    ? ["-a", "Brave Browser", "https://localhost:5190/"]
    : ["https://localhost:5190/"];
  if (spawnSync("/usr/bin/open", args).status !== 0)
    console.log(
      "Open https://localhost:5190/ in the browser with your PickNote extension.",
    );
}
await acquire();
try {
  if (process.argv[2] === "stop") {
    if (await stop())
      console.log(
        "PickNote stopped. Saved notebook data remains on the tablet.",
      );
  } else if (process.argv[2] === "start") {
    const config = resolveLanConfig({
      ...process.env,
      LAN_PORT: "5190",
      SIGNAL_PORT: "8790",
    });
    let running = await status();
    if (running && running.origin !== config.origin) {
      console.log(
        "Wi-Fi address changed. Notebook data remains at the previous browser origin; use an editable backup to recover it at the new origin.",
      );
      await stop();
      running = undefined;
    }
    if (!running) {
      let existing: any;
      try {
        existing = await health();
      } catch {}
      if (existing) {
        if (existing.pairingBaseUrl !== config.origin)
          throw Error(
            "A manual PickNote server uses another LAN address. Stop it with Control-C before starting here.",
          );
        console.log(
          "Reusing the already running manual PickNote server. Stop it in its original terminal.",
        );
        openHost();
      } else {
        if (!existsSync("experiments/combined-feasibility/dist/index.html"))
          throw Error("Build missing: run pnpm build:combined once.");
        if (!existsSync(".certs/rootCA.crt"))
          throw Error(
            "Existing trusted CA missing. Restore .certs before starting; this launcher will not replace it.",
          );
        const log = resolve(runtime, "server.log");
        if (existsSync(log) && statSync(log).size > 1048576)
          writeFileSync(log, "");
        const fd = openSync(log, "a", 0o600);
        const child = spawn(
          process.execPath,
          ["--import", "tsx", "scripts/personal-server.ts"],
          {
            cwd: process.cwd(),
            env: process.env,
            detached: true,
            stdio: ["ignore", fd, fd],
          },
        );
        child.unref();
        closeSync(fd);
        let ready = false;
        for (let i = 0; i < 100; i++) {
          await delay(200);
          running = await status();
          if (running) {
            await health();
            ready = true;
            break;
          }
          if (child.exitCode !== null) break;
        }
        if (!ready)
          throw Error(
            "PickNote did not start. Read .picknote-runtime/server.log; no second server was started.",
          );
        console.log("PickNote ready. Pair the tablet using a fresh laptop QR.");
        openHost();
      }
    } else {
      await health();
      console.log("PickNote already running; reusing it.");
      openHost();
    }
    console.log(
      "Laptop: https://localhost:5190/\nTablet origin: " +
        config.origin +
        "\nShutdown: double-click Stop PickNote.command after Saved.",
    );
  } else throw Error("Use start or stop");
} finally {
  rmSync(lock, { recursive: true, force: true });
}
