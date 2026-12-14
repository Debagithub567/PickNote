import { build } from "vite";
import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url)),
  fixture = process.argv.includes("--fixture");
const host = fixture ? "http://localhost:5190" : "https://localhost:5190";
const outDir = resolve(
  root,
  fixture ? "../../test-results-combined/extension" : "dist-extension",
);
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
for (const entry of ["content", "background", "host"])
  await build({
    root,
    configFile: false,
    define: {
      __S2_FIXTURE__: JSON.stringify(fixture),
      __COMBINED_HOST__: JSON.stringify(host),
    },
    build: {
      outDir,
      emptyOutDir: false,
      target: "chrome116",
      lib: {
        entry: resolve(root, `extension/${entry}.ts`),
        name: "PickNoteCombined",
        formats: [entry === "background" ? "es" : "iife"],
        fileName: () => `${entry}.js`,
      },
    },
  });
const manifest = JSON.parse(
  await readFile(resolve(root, "../S2-youtube-capture/manifest.json"), "utf8"),
);
manifest.name =
  "PickNote combined feasibility" +
  (fixture ? " (LOCAL FIXTURE TEST BUILD)" : "");
manifest.version = "0.1.0";
manifest.description =
  "Isolated local capture-to-notebook feasibility experiment";
manifest.host_permissions = [
  fixture ? "http://localhost/*" : "https://localhost/*",
];
if (fixture) manifest.content_scripts[0].matches = ["http://127.0.0.1/*"];
manifest.content_scripts.push({
  matches: manifest.host_permissions,
  js: ["host.js"],
  run_at: "document_idle",
});
await writeFile(
  resolve(outDir, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log("Combined extension: " + outDir);
