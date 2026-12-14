import { defineConfig } from "@playwright/test";
export default defineConfig({
  outputDir: "test-results-s1",
  testDir: "./tests/s1-browser",
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: "http://localhost:5175",
    headless: true,
    launchOptions: { chromiumSandbox: true },
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "pnpm --filter @picknote/s1-handwriting build && pnpm --filter @picknote/s1-handwriting preview",
    url: "http://localhost:5175",
    reuseExistingServer: false,
    timeout: 30000,
  },
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results-s1/results.json" }],
  ],
});
