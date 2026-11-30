import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:4174" },
  webServer: { command: "node scripts/serve.mjs 4174", port: 4174, reuseExistingServer: true },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    // Safari's engine and Firefox: run with `npx playwright test --project=webkit --project=firefox`.
    { name: "webkit", use: { browserName: "webkit", viewport: { width: 1440, height: 900 } } },
    { name: "firefox", use: { browserName: "firefox", viewport: { width: 1440, height: 900 } } },
  ],
});
