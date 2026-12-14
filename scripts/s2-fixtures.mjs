import { spawnSync } from "node:child_process";
import { mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("experiments/S2-youtube-capture/.fixtures");
mkdirSync(dir, { recursive: true });
for (const [name, size, seconds] of [
  ["360p", "640x360", 6],
  ["1080p", "1920x1080", 3],
  ["2160p", "3840x2160", 2],
]) {
  const file = resolve(dir, `${name}.webm`);
  if (existsSync(file)) continue;
  const result = spawnSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      `testsrc2=size=${size}:rate=12`,
      "-t",
      String(seconds),
      "-an",
      "-c:v",
      "libvpx",
      "-deadline",
      "realtime",
      "-cpu-used",
      "8",
      "-b:v",
      "2M",
      "-y",
      file,
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0)
    throw Error(
      "ffmpeg with libvpx is required to generate controlled S2 fixtures",
    );
  console.log(`Generated local ${name} video fixture`);
}
