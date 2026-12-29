import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

/** The version the app says on every /v1/family call, as its package.json has it: no operating system. */
export const APP_VERSION = (JSON.parse(readFileSync(join(__dirname, "../package.json"), "utf8")) as { version: string }).version;
export const FAMILY = { "Mikraal-App": APP_VERSION };

export const TERMS_VERSION = "BORRADOR-2026-12";
export const DEMO_EMAIL = "carla.molina@example.com";

/** A new invented address for each test, so tests running at once do not share accounts. */
export const newEmail = () => `prueba-${randomUUID().slice(0, 8)}@example.com`;

async function call(page: Page, method: string, path: string, data?: unknown) {
  const response = await page.request.fetch(`/fake${path}`, { method, data });
  if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()}`);
  return response.status() === 204 ? undefined : response.json();
}

/** Leaves this browser's session back from the provider, with the account still to be created. */
export async function backFromProvider(page: Page, email = newEmail()) {
  return call(page, "POST", "/v1/access/sign-up", { email });
}

/** Leaves this browser's session at 05, with the account created. */
export async function reachDetails(page: Page, email = newEmail()) {
  await backFromProvider(page, email);
  return call(page, "POST", "/v1/access/account", { adult: true, termsVersion: TERMS_VERSION, language: "es-ES" });
}

/** At the fake provider, which stands for the real one's pages. */
export async function throughProvider(page: Page, email: string) {
  await expect(page).toHaveURL(/\/simulador\/proveedor\?/);
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Seguir" }).click();
}

export async function setScenario(page: Page, scenario: "normal" | "lento" | "error" | "sin-conexion") {
  await page.context().addCookies([{ name: "mikraal-simulacion", value: scenario, domain: "localhost", path: "/" }]);
}

/** Every request body the page sent, to check what leaves the browser. */
export function recordRequests(page: Page) {
  const sent: { url: string; body: string }[] = [];
  page.on("request", (r) => sent.push({ url: r.url(), body: r.postData() ?? "" }));
  return sent;
}

/** Leaves this browser's session signed in, with the details of 05 saved. */
export async function signedIn(page: Page, email = newEmail()) {
  await reachDetails(page, email);
  return call(page, "PATCH", "/v1/access/me", { name: "Nora", surnames: "Prueba Sintética", language: "es-ES" });
}

export const BREZO = "0193f1a0-0000-7000-8000-000000000214";
export const BREZO_ALTO = "0193f1a0-0000-7000-8000-000000000061";
/** The link of the one below, as long as the real ones and with their characters. */
export const RETAMA_LINK = "Retama_enlace-Inventado";
export const RETAMA_LINK_ONLY = "0193f1a0-0000-7000-8000-000000000099";
