import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { cutTexts, settle } from "../e2e/screen-checks";
import { SEED_TOTP } from "./helpers";

// Mikraal's pages in the local Keycloak (infra/local/keycloak/extension).

export const REALM = "http://localhost:8180/realms/mikraal";
export const KRAAL = "http://localhost:3001";
export const APP = "http://localhost:3000";

/** The six digits of the seed's second factor now. */
export function code() {
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac("sha1", SEED_TOTP).update(step).digest();
  return String((h.readUInt32BE(h[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** In the place of the kraal's web, which these tests do not start: only so that the way back finds somebody. */
export async function standInForTheKraal() {
  const server = createServer((_, answer) => answer.end("kraal"));
  await new Promise<void>((ready, failed) => server.once("error", failed).listen(3001, ready));
  return () => new Promise((closed) => server.close(closed));
}
export const BACK_AT_THE_KRAAL = /^http:\/\/localhost:3001\/v1\/session\/callback\?.*code=/;

/** As the kraal's web sends people to the provider. */
export async function fromTheKraal(page: Page, intent: "sign-in" | "sign-up" = "sign-in") {
  const answer = await fetch(`${process.env.MIKRAAL_API_URL ?? "http://localhost:8080"}/v1/session/sign-in`, {
    method: "POST",
    headers: { Origin: KRAAL, "Content-Type": "application/json", "Mikraal-App": "0.1.0" },
    body: JSON.stringify({ intent }),
  });
  await page.goto((await answer.json()).authorizationUrl);
}

export async function fromTheApp(page: Page, button: "Entrar" | "Crear una cuenta") {
  await page.goto("/entrar");
  await page.getByRole("button", { name: button }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:8180\//);
}

/** What the browser complains about, a content security policy above all, and what is asked of any other site. */
export function complaints(page: Page) {
  const found: string[] = [];
  page.on("console", (m) => {
    // The error pages answer with their status, which the browser says too.
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource") && m.location().url.includes(":8180")) found.push(m.text());
  });
  page.on("pageerror", (e) => found.push(String(e)));
  page.on("request", (r) => {
    if (!/^(http:\/\/localhost:(3000|3001|8180)\/|data:|blob:)/.test(r.url())) found.push(r.url());
  });
  return found;
}

const SIZES = [
  ["390", { width: 390, height: 844 }],
  ["360", { width: 360, height: 740 }],
  ["escritorio", { width: 1280, height: 800 }],
] as const;

/** The page as it is now in every size and with large text, against its reference, and WCAG 2.2 AA with axe. */
export async function checkPage(page: Page, name: string) {
  await settle(page);
  // The seconds left are whatever they are.
  await page.locator("[data-seconds-left]").evaluateAll((all) =>
    all.forEach((e) => {
      const still = e.cloneNode() as HTMLElement;
      still.textContent = "Otro correo en 0:45";
      e.replaceWith(still);
    }),
  );
  for (const [size, viewport] of SIZES) {
    await page.setViewportSize(viewport);
    await expect.soft(page).toHaveScreenshot(`${name}-${size}.png`);
    expect.soft(await cutTexts(page), `${name} at ${size}`).toEqual([]);
  }
  await page.setViewportSize(SIZES[0][1]);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), name).toEqual([]);

  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await expect.soft(page).toHaveScreenshot(`${name}-letra-200.png`);
  expect.soft(await cutTexts(page), `${name} with text at 200 %`).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${name} with text at 200 %`).toBeLessThanOrEqual(390);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.soft(page).toHaveScreenshot(`${name}-letra-200-final.png`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
}
