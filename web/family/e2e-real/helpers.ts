import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import type { Family } from "../../e2e-support/group";

const MAILBOX = "http://localhost:8025";
const BACKEND = process.env.MIKRAAL_API_URL ?? "http://localhost:8080";
export const PROVIDER = /^http:\/\/localhost:8180\//;
export const SESSION_COOKIE = "__Host-mikraal-family";

/** The local environment's test secrets, from the root `.env`, which is never committed. */
const fromEnv = (name: string) => {
  const env = readFileSync(join(__dirname, "../../../.env"), "utf8");
  const value = env.match(new RegExp(`^${name}=(.+)$`, "m"))?.[1]?.trim();
  if (!value) throw new Error(`Missing ${name} in .env: run make up`);
  return value;
};
export const SEED_PASSWORD = fromEnv("SEED_PASSWORD");
/** The secret of the seed's second factors. */
export const SEED_TOTP = fromEnv("SEED_TOTP");

export const ANA = "ana.campos@example.com";
export const JAVIER = "javier.herrero@example.com";

export const newEmail = () => `app-${randomUUID().slice(0, 8)}@example.com`;
export const newPassword = () => `made-up-${randomUUID()}`;

/** The last email with that subject, once it arrives, and the link the person would open. */
export async function lastEmail(page: Page, email: string, subject: string) {
  let last = { html: "", text: "", link: "" };
  await expect
    .poll(async () => {
      const query = encodeURIComponent(`to:"${email}" subject:"${subject}"`);
      const found = await (await page.request.get(`${MAILBOX}/api/v1/search?query=${query}`)).json();
      if (!found.messages?.length) return "";
      const message = await (await page.request.get(`${MAILBOX}/api/v1/message/${found.messages[0].ID}`)).json();
      last = { html: message.HTML, text: message.Text, link: message.Text.match(/https?:\/\/\S+/)?.[0] ?? "" };
      return last.link;
    })
    .not.toBe("");
  return last;
}
export const CONFIRM = "Confirma tu correo";
export const NOTICE = "Ya tienes cuenta";
export const RECOVER = "Elige otra contraseña";

/** At the provider's registration page: address, email verified through its link and password. Ends back in the app. */
export async function signUpAtProvider(page: Page, email = newEmail()) {
  await expect(page).toHaveURL(PROVIDER);
  await page.locator("input[name=email]").fill(email);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Te hemos escrito" })).toBeVisible();
  await page.goto((await lastEmail(page, email, CONFIRM)).link);
  const password = newPassword();
  await choosePassword(page, password);
  return { email, password };
}

export async function choosePassword(page: Page, password: string) {
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByLabel("Escríbela otra vez").fill(password);
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
}

/** At the provider's sign-in page. */
export async function signInAtProvider(page: Page, email: string, password = SEED_PASSWORD) {
  await expect(page).toHaveURL(PROVIDER);
  // If it still remembers who it was, it only asks for the password again.
  const username = page.locator("input[name=username]");
  if (await username.isEditable()) await username.fill(email);
  await page.locator("input[name=password]").fill(password);
  await page.locator("[type=submit]").first().click();
}

/** 05, with the two boxes that create the account. */
export async function fillDetails(page: Page) {
  await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  await expect(page.getByRole("checkbox", { name: "Tengo 18 años o más" })).toBeVisible();
  await page.getByLabel("Nombre", { exact: true }).fill("Carla");
  await page.getByLabel("Apellidos").fill("Molina Inventada");
  await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
  await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
  await page.getByRole("button", { name: "Seguir" }).click();
}

/** A new person, signed up from the welcome and ready to look for a group. */
export async function newPerson(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  const person = await signUpAtProvider(page);
  await fillDetails(page);
  await expect(page).toHaveURL(/\/buscar-grupo$/);
  return person;
}

/** The public id of a seed group, found as the app finds it. Needs the session. */
export async function groupId(page: Page, text: string) {
  return page.evaluate(async (q) => {
    const r = await fetch(`/v1/family/groups?text=${q}`, { headers: { "Mikraal-App": "0.1.0" } });
    return (await r.json()).groups[0].id as string;
  }, text);
}

/** Not with the page's requests: they carry its cookie, and the backend rejects a change that does not come from the app. */
async function clock(method: "PUT" | "DELETE", body?: unknown) {
  const r = await fetch(`${BACKEND}/v1/dev/clock`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`The backend's clock: ${r.status}`);
}
export const moveClock = (minutes: number) => clock("PUT", { now: new Date(Date.now() + minutes * 60_000).toISOString() });
export const resetClock = () => clock("DELETE");

/** Everything a script of the page can read in the browser, in one text; the draft apart. */
export async function readableStorage(page: Page) {
  return page.evaluate(async () => {
    const all = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
    const databases: Record<string, unknown> = {};
    for (const { name } of await indexedDB.databases()) {
      const db = await all(indexedDB.open(name!));
      for (const store of db.objectStoreNames) databases[`${name}/${store}`] = await all(db.transaction(store).objectStore(store).getAll());
      db.close();
    }
    const cached: string[] = [];
    let cachedText = "";
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        cached.push(new URL(request.url).pathname);
        cachedText += await (await cache.match(request))!.clone().text();
      }
    }
    return {
      plain: JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie,
      databases,
      cached,
      cachedText,
    };
  });
}

/** Signed in through the provider, in the home of the group. */
export async function enter(page: Page, family: Family, name = "Madre") {
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(page, family.email);
  await expect(page.getByRole("heading", { name: `Hola, ${name}` })).toBeVisible();
}

/** Nothing of theirs is left where the page can read it, nor in the address. */
export async function nothingPersonal(page: Page, family: Family, ...more: string[]) {
  const kept = await readableStorage(page);
  for (const p of [family.email, family.surnames, ...family.children.map((c) => c.name), ...more]) {
    expect(kept.plain).not.toContain(p);
    expect(kept.cachedText).not.toContain(p);
    expect(decodeURIComponent(page.url())).not.toContain(p);
  }
  expect(kept.cached.every((p) => p === "/" || p === "/manifest.webmanifest" || /^\/(_next\/static|brand|icons)\//.test(p))).toBe(true);
  expect(Object.values(kept.databases).flat()).toEqual([]);
}
