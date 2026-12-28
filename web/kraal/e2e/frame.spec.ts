import { expect, test } from "@playwright/test";
import type { PersonaId, Scenario } from "../lib/fake/simulation";
import { open, SAMPLES, simulate } from "./helpers";

const SEEN: Record<PersonaId, string[]> = {
  "group-coordinator": ["Solicitudes", "Censo", "Familias", "Documentos", "Comunicación", "Ajustes del grupo"],
  "section-coordinator": ["Solicitudes", "Censo", "Documentos", "Comunicación"],
  secretary: ["Solicitudes", "Censo", "Familias", "Documentos", "Comunicación"],
  treasurer: [],
  scouter: ["Censo", "Documentos", "Comunicación"],
};

for (const [persona, destinations] of Object.entries(SEEN) as [PersonaId, string[]][]) {
  test(`${persona} sees only the destinations the server allows, and none is dead`, async ({ page }) => {
    await simulate(page, { persona });
    await page.goto(`${SAMPLES}/censo`);
    const links = page.getByRole("navigation", { name: "Principal" }).getByRole("link");
    await expect(links).toHaveText(destinations);
    for (const link of await links.all()) {
      expect((await page.request.get((await link.getAttribute("href"))!)).status()).toBe(200);
    }
  });
}

test("the application offers no destination until one has a screen", async ({ page }) => {
  await open(page, "inicio");
  await expect(page.getByText("Brezo 214")).toBeVisible();
  await expect(page.getByText("Ronda 2026–27")).toBeVisible();
  await expect(page.getByText("Marta Ibáñez")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);
});

test("the menu, only with the keyboard: it opens, keeps the focus, goes and gives it back", async ({ page }) => {
  await page.setViewportSize({ width: 1199, height: 800 });
  await open(page, "censo");
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();
  const button = page.getByRole("button", { name: "Menú" });
  await button.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "Menú" });
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    await expect(menu.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();

  await page.keyboard.press("Enter");
  await menu.getByRole("link", { name: "Familias" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/familias$/);
  await expect(menu).toBeHidden();
});

test("at 1200 the navigation is on the side and there is no menu", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await open(page, "censo");
  const navigation = page.getByRole("navigation", { name: "Principal" });
  await expect(navigation.getByRole("link", { name: "Censo" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Menú" })).toBeHidden();
});

test("the first stop of the keyboard skips to the content", async ({ page }) => {
  await open(page, "documento");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  const trail = page.getByRole("navigation", { name: "Ruta" });
  await expect(trail.getByRole("listitem")).toHaveText([/Documentos/, "Documento de identidad"]);
});

test("the bell says how many there are, and what they are", async ({ page }) => {
  await open(page, "censo");
  await page.getByRole("button", { name: "Pendiente de tu decisión: 9" }).press("Enter");
  const panel = page.getByRole("dialog", { name: "Pendiente de tu decisión" });
  await expect(panel.getByRole("listitem")).toHaveText([/Inscripciones.*mié 28 oct.*5/, /Documentos.*3/, /Cambios de datos.*1/]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Pendiente/ })).toBeFocused();
});

const PROBLEMS: [Scenario, string, boolean][] = [
  ["error", "Algo ha fallado por nuestra parte.", true],
  ["offline", "No hay conexión.", true],
  ["no-group", "Con esta cuenta no gestionas ningún grupo.", true],
  ["signed-out", "Tu sesión ha terminado.", false],
];
for (const [scenario, text, canRetry] of PROBLEMS) {
  test(`${scenario}: it says what happens, and shows neither navigation nor content`, async ({ page }) => {
    await simulate(page, { scenario });
    await page.goto(`${SAMPLES}/censo`);
    await expect(page.locator("main").getByRole("alert")).toContainText(text);
    await expect(page.getByRole("button", { name: "Intentarlo otra vez" })).toHaveCount(canRetry ? 1 : 0);
    await expect(page.getByText("Lucía Herrero")).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);
  });
}

test("trying again after an error works", async ({ page }) => {
  await simulate(page, { scenario: "error" });
  await page.goto(`${SAMPLES}/censo`);
  const again = page.getByRole("button", { name: "Intentarlo otra vez" });
  await expect(again).toBeVisible();
  await simulate(page, { scenario: "normal" });
  await again.click();
  await expect(page.getByRole("heading", { name: "Censo" })).toBeVisible();
});

test("without a connection it says so, and loads by itself when it comes back", async ({ page, context }) => {
  await page.goto("/simulador");
  await page.getByRole("link", { name: "Abrir la web" }).waitFor();
  await page.route("**/fake/v1/**", (route) => route.abort("internetdisconnected"));
  await page.goto("/");
  await expect(page.getByText("Sin conexión", { exact: true })).toBeVisible({ timeout: 10_000 });
  await page.unroute("**/fake/v1/**");
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
});

test("while it loads it says so", async ({ page }) => {
  await simulate(page, { scenario: "slow" });
  await page.goto(`${SAMPLES}/censo`);
  await expect(page.getByRole("status").first()).toHaveText("Cargando…");
  await expect(page.getByRole("heading", { name: "Censo" })).toBeVisible({ timeout: 10_000 });
});

test("without the second factor there is no way in, and it says why", async ({ page }) => {
  await simulate(page, { scenario: "no-second-factor" });
  await page.goto(`${SAMPLES}/censo`);
  await expect(page.getByText("verificación en dos pasos")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Censo" })).toHaveCount(0);
});

test("if what is pending cannot be asked, the bell does not say there is nothing", async ({ page }) => {
  await page.route("**/fake/v1/kraal/summary", (route) =>
    route.fulfill({ status: 403, contentType: "application/problem+json", body: '{"status":403,"code":"second-factor-required"}' }),
  );
  await page.goto(`${SAMPLES}/censo`);
  await page.getByRole("button", { name: "Pendiente de tu decisión", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("verificación en dos pasos");
});

test("the simulator changes who works and how it answers", async ({ page }) => {
  await page.goto("/simulador");
  await page.getByRole("button", { name: "Tesorería" }).click();
  await expect(page.getByRole("button", { name: "Tesorería" })).toHaveAttribute("aria-pressed", "true");
  await page.goto(`${SAMPLES}/pagos`);
  await expect(page.getByText("Óscar Benítez")).toBeVisible();
});
