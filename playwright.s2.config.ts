import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/s2-browser",
  outputDir:
    process.env.S2_BROWSER === "brave"
      ? "test-results-s2/brave"
      : "test-results-s2/browser",
  timeout: 60000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5180", trace: "retain-on-failure" },
  webServer: {
    command:
      "node scripts/s2-fixtures.mjs && pnpm --filter @picknote/s2-youtube-capture build:test && node scripts/s2-fixture-server.mjs",
    url: "http://127.0.0.1:5180/watch?v=abcdefghijk",
    reuseExistingServer: false,
    timeout: 60000,
  },
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          process.env.S2_BROWSER === "brave"
            ? "test-results-s2/brave-results.json"
            : "test-results-s2/results.json",
      },
    ],
  ],
});
