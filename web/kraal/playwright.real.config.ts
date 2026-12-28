import { defineConfig } from "@playwright/test";

/**
 * This web against the real backend and Keycloak of the local environment (`make up && make seed` first):
 * `pnpm e2e:kraal:real`. Apart from the fast ones (`pnpm e2e:kraal`), which need no Docker. The build is the production
 * one, without the fake data. Port 3001 is the only one the local provider sends people of the kraal back to. One worker
 * and never at the same time as the family app's: some tests move the backend's clock.
 */
export default defineConfig({
  testDir: "./e2e-real",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3001", viewport: { width: 1440, height: 900 }, locale: "es-ES", trace: "off" },
  projects: [
    // Only Chromium: Safari's engine does not keep `Secure` cookies on http://localhost.
    { name: "chromium", use: { browserName: "chromium" } },
  ],
  webServer: {
    command: "pnpm build && pnpm exec next start -p 3001",
    url: "http://localhost:3001",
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
