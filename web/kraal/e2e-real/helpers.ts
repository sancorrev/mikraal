import { expect, type Page } from "@playwright/test";
import { BACKEND, SEED_PASSWORD, setting } from "../../e2e-support/group";
import { totp } from "../../e2e-support/totp";

export const PROVIDER = /^http:\/\/localhost:8180\//;
export const SESSION_COOKIE = "__Host-mikraal-kraal";

/** People of the seed. Marta coordinates the group; Irene, only the troop; Pablo is the secretary; Ana, a mother. */
export const MARTA = "marta.gil@example.com";
export const IRENE = "irene.molina@example.com";
export const PABLO = "pablo.ruiz@example.com";
/** Raúl, a scouter of the troop. And Tomás, who coordinates the other group, Drago 77. */
export const RAUL = "raul.prieto@example.com";
export const TOMAS = "tomas.rivero@example.com";
export const ANA = "ana.campos@example.com";

/** The provider's pages, by the names of their fields: how they look is not this web's business. */
export async function passwordAtProvider(page: Page, email: string) {
  await expect(page).toHaveURL(PROVIDER);
  const password = page.locator("input[name=password]");
  await expect(password).toBeVisible();
  // If it still remembers who it was, it only asks for the password again.
  const username = page.locator("input[name=username]");
  if (await username.isEditable()) await username.fill(email);
  await password.fill(SEED_PASSWORD);
  await page.locator("[type=submit]").first().click();
}

export async function codeAtProvider(page: Page) {
  const code = page.locator("input[name=otp]");
  await expect(code).toBeVisible();
  await code.fill(totp(setting("SEED_TOTP")));
  await page.locator("[type=submit]").first().click();
}

/** From wherever the page is asking to sign in, to that same page with the session open. */
export async function signIn(page: Page, email: string) {
  await page.getByRole("button", { name: "Entrar" }).click();
  await passwordAtProvider(page, email);
  await codeAtProvider(page);
  await expect(page).toHaveURL(/^http:\/\/localhost:3001\/(?!entrando)/);
}

export async function openAs(page: Page, email: string, path = "/") {
  await page.goto(path);
  await signIn(page, email);
}

/** Not with the page's requests: they carry its cookie, and the backend rejects a change that does not come from the web. */
async function clock(method: "PUT" | "DELETE", body?: unknown) {
  const answer = await fetch(`${BACKEND}/v1/dev/clock`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!answer.ok) throw new Error(`The backend's clock: ${answer.status}`);
}
export const moveClock = (minutes: number) => clock("PUT", { now: new Date(Date.now() + minutes * 60_000).toISOString() });
export const resetClock = () => clock("DELETE");

/** Everything a script of the page can find kept in the browser. */
export const keptInBrowser = (page: Page) =>
  page.evaluate(async () => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
    databases: (await indexedDB.databases()).map(({ name }) => name),
    caches: await caches.keys(),
    cookies: document.cookie,
  }));
export const NOTHING_KEPT = { local: {}, session: {}, databases: [], caches: [], cookies: "" };

/** All the addresses the browser asks for or shows. */
export function addressesOf(page: Page) {
  const seen: string[] = [];
  page.on("request", (request) => seen.push(request.url()));
  page.on("framenavigated", (frame) => seen.push(frame.url()));
  return seen;
}
