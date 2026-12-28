import { defineConfig } from "@playwright/test";

/**
 * The app against the real backend and Keycloak of the local environment (`make up && make seed` first): `pnpm e2e:real`.
 * Apart from the fast ones (`pnpm e2e`), which need no Docker. The build is the production one, without the fake data.
 * Port 3000 is the only one the local provider sends people back to. One worker: a test moves the backend's clock.
 */
export default defineConfig({
  testDir: "./e2e-real",
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3000", viewport: { width: 390, height: 844 }, locale: "es-ES", trace: "off" },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  projects: [
    // Only Chromium: Safari's engine does not keep `Secure` cookies on http://localhost.
    { name: "chromium", use: { browserName: "chromium" } },
  ],
  webServer: {
    command: "pnpm build && pnpm exec next start -p 3000",
    url: "http://localhost:3000",
    // Never somebody else's server: it could be the one with the fake data.
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      MIKRAAL_DEPLOYMENT: "production",
      MIKRAAL_DIST: ".next-real",
      MIKRAAL_API_URL: process.env.MIKRAAL_API_URL ?? "http://localhost:8080",
    },
  },
});
