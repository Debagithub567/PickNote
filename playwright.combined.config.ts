import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/combined-browser",
  outputDir:
    process.env.COMBINED_BROWSER === "brave"
      ? "test-results-combined/brave"
      : "test-results-combined/chromium",
  timeout: 60000,
  workers: 1,
  // Session QR/link credentials must not be captured in browser trace logs.
  use: { baseURL: "http://localhost:5190", trace: "off" },
  webServer: [
    ...(process.env.COMBINED_RESTART_TEST
      ? []
      : [
          {
            command:
              "pnpm --filter @picknote/combined-feasibility build:extension:test && pnpm dev:combined",
            url: "http://localhost:5190",
            reuseExistingServer: false,
            timeout: 30000,
          },
        ]),
    {
      command:
        (process.env.COMBINED_RESTART_TEST
          ? "pnpm --filter @picknote/combined-feasibility build:extension:test && "
          : "") +
        "node scripts/s2-fixtures.mjs && node scripts/s2-fixture-server.mjs",
      url: "http://127.0.0.1:5180/watch?v=abcdefghijk",
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          process.env.COMBINED_BROWSER === "brave"
            ? "test-results-combined/brave-results.json"
            : "test-results-combined/results.json",
      },
    ],
  ],
});
