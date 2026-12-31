import { defineConfig } from "@playwright/test";

const port = Number(process.env.PORT ?? 3101);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1440, height: 900 },
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    trace: "off",
    // As on anybody's computer: without it, the browser cannot save a file whose name has an accent.
    launchOptions: { env: { ...process.env, LC_ALL: "C.UTF-8" } as Record<string, string> },
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{arg}{ext}",
  // WebKit is missing: its download was blocked where this was made. See docs/progreso-web-kraal.md.
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    // The production build with the invented data.
    command: `pnpm build && pnpm exec next start -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: { NEXT_TELEMETRY_DISABLED: "1", MIKRAAL_DEPLOYMENT: "local" },
  },
});
