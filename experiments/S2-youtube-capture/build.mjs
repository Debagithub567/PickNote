import { build } from "vite";
import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const fixture = process.argv.includes("--fixture");
const outDir = resolve(
  root,
  fixture ? "../../test-results-s2/extension" : "dist",
);
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
for (const entry of ["content", "background"])
  await build({
    root,
    configFile: false,
    define: { __S2_FIXTURE__: JSON.stringify(fixture) },
    build: {
      outDir,
      emptyOutDir: false,
      target: "chrome116",
      lib: {
        entry: resolve(root, `src/${entry}.ts`),
        name: `PickNoteS2${entry}`,
        formats: [entry === "content" ? "iife" : "es"],
        fileName: () => `${entry}.js`,
      },
    },
  });
const manifest = JSON.parse(
  await readFile(resolve(root, "manifest.json"), "utf8"),
);
if (fixture) {
  manifest.name += " (LOCAL FIXTURE TEST BUILD)";
  manifest.content_scripts[0].matches = ["http://127.0.0.1/*"];
}
await writeFile(
  resolve(outDir, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(
  `${fixture ? "Fixture-only test" : "Unpacked YouTube"} extension: ${outDir}`,
);
