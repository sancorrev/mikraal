import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    trace: "off",
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{arg}{ext}",
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    // WebKit is the engine of the iPhone. It is close to Safari, not the same as a real phone.
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    // The production build, so the service worker and the static HTML are the real ones.
    command: `pnpm build && pnpm exec next start -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: { NEXT_TELEMETRY_DISABLED: "1", MIKRAAL_DEPLOYMENT: "local" },
  },
});
