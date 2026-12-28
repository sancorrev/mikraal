import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { PERSONA_COOKIE, SCENARIO_COOKIE, type PersonaId, type Scenario } from "../lib/fake/simulation";

export const SAMPLES = "/galeria/marco";

/** Every screen there is, and the text that says it has finished loading. */
export const SCREENS = {
  inicio: { path: "/", ready: "Aún no hay nada que gestionar" },
  censo: { path: `${SAMPLES}/censo`, ready: "8 educandos" },
  solicitudes: { path: `${SAMPLES}/solicitudes`, ready: "Carmen Vega" },
  familias: { path: `${SAMPLES}/familias`, ready: "Aún no hay familias" },
  documento: { path: `${SAMPLES}/documentos`, ready: "Aún no hay versiones" },
  error: { path: `${SAMPLES}/comunicacion`, ready: "No hemos podido cargarlo" },
  "sin-conexion": { path: `${SAMPLES}/actividades`, ready: "Sin conexión" },
  cargando: { path: `${SAMPLES}/pagos`, ready: "Cargando…" },
  "segundo-paso": { path: `${SAMPLES}/ajustes`, ready: "Hay que entrar" },
  galeria: { path: "/galeria", ready: "Lo ya cargado sigue a la vista." },
} as const;
export type ScreenName = keyof typeof SCREENS;
export const SCREEN_NAMES = Object.keys(SCREENS) as ScreenName[];

export async function open(page: Page, name: ScreenName) {
  const { path, ready } = SCREENS[name];
  await page.goto(path);
  if (name !== "galeria") await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(ready, { exact: true }).first()).toBeVisible();
  // The bell is the last to know.
  if (name !== "galeria") await expect(page.getByRole("button", { name: /^Pendiente de tu decisión:/ })).toBeVisible();
}

export async function simulate(page: Page, { persona, scenario }: { persona?: PersonaId; scenario?: Scenario }) {
  const cookie = (name: string, value: string) => ({ name, value, domain: "localhost", path: "/" });
  await page.context().addCookies([
    ...(persona ? [cookie(PERSONA_COOKIE, persona)] : []),
    ...(scenario ? [cookie(SCENARIO_COOKIE, scenario)] : []),
  ]);
}

/** Text at 200 %, as the browser's font size does it. */
export const enlargeText = (page: Page) => page.evaluate(() => void (document.documentElement.style.fontSize = "200%"));

export async function expectNoAxeProblems(page: Page) {
  // Half-way through appearing, colours are not the real ones.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

export const expectNoSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
