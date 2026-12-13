import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://localhost:5173",
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 }, defaultBrowserType: "chromium" },
    },
  ],
  webServer: [
    { command: "npm run dev", cwd: "../server", port: 4000, reuseExistingServer: true },
    { command: "npm run dev -- --strictPort", url: "http://localhost:5173", reuseExistingServer: true },
  ],
});
