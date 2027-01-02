import { expect, test } from "@playwright/test";
import type { PersonaId, Scenario } from "../lib/fake/simulation";
import { goToArea, open, recordRequests, SAMPLES, simulate, waiting } from "./helpers";

const SEEN: Record<PersonaId, string[]> = {
  "group-coordinator": ["Solicitudes", "Censo", "Familias", "Documentos", "Comunicación", "Actividades", "Pagos", "Ajustes del grupo"],
  "section-coordinator": ["Solicitudes", "Censo", "Documentos", "Comunicación", "Actividades"],
  secretary: ["Solicitudes", "Censo", "Familias", "Documentos", "Comunicación", "Actividades"],
  treasurer: ["Pagos"],
  scouter: ["Censo", "Documentos", "Comunicación", "Actividades"],
};

for (const [persona, destinations] of Object.entries(SEEN) as [PersonaId, string[]][]) {
  test(`${persona} sees only the destinations the server allows, and none is dead`, async ({ page }) => {
    await simulate(page, { persona });
    await page.goto(`${SAMPLES}/censo`);
    const links = page.getByRole("navigation", { name: "Principal" }).getByRole("link");
    // Next to the name there may be how many wait.
    await expect(links).toHaveText(destinations.map((name) => new RegExp(`^${name}`)));
    for (const link of await links.all()) {
      expect((await page.request.get((await link.getAttribute("href"))!)).status()).toBe(200);
    }
  });
}

test("the application only offers what has a screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Brezo 214", { exact: true })).toBeVisible();
  await expect(page.getByText("Ronda 2026–27", { exact: true })).toBeVisible();
  await expect(page.getByText("Marta Ibáñez")).toBeVisible();
  const links = page.getByRole("navigation", { name: "Principal" }).getByRole("link");
  await expect(links).toHaveText(["Inicio", /^Solicitudes/, "Censo", "Familias", "Documentos", "Comunicación", "Actividades", "Pagos", "Ajustes del grupo"]);
  await expect(links.first()).toHaveAttribute("aria-current", "page");
  await expect(links.nth(1)).toHaveAccessibleName(/21 por decidir/);
});

test("choosing another destination while «Solicitudes» is still leading somewhere wins", async ({ page }) => {
  const gate = () => {
    let open = () => {};
    const isOpen = new Promise<void>((resolve) => (open = resolve));
    return { open, isOpen };
  };
  const [summary, roster] = [gate(), gate()];
  await page.route("**/v1/kraal/summary", async (route) => void (await summary.isOpen, await route.continue()));
  await page.route(/\/censo\?_rsc/, async (route) => void (await roster.isOpen, await route.continue()));
  await page.goto("/solicitudes");
  await expect(page).toHaveURL(/\/solicitudes$/);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Censo" }).click();
  // While the page chosen is still on its way, where the first one leads is known.
  const known = page.waitForResponse("**/v1/kraal/summary");
  summary.open();
  await known;
  await page.waitForTimeout(300);
  roster.open();
  await expect(page.getByRole("heading", { level: 1, name: "Censo" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(/\/censo$/);
});

test("whoever has nothing to do here yet is told so, with no menu", async ({ page }) => {
  await open(page, "inicio-vacio");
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

test("the bell says how many there are, what they are, and leads to what can be answered here", async ({ page }) => {
  await open(page, "censo");
  await page.getByRole("button", { name: "Pendiente de tu decisión: 24" }).press("Enter");
  const panel = page.getByRole("dialog", { name: "Pendiente de tu decisión" });
  await expect(panel.getByRole("listitem")).toHaveText([/Inscripciones.*5/, /Lista de espera.*2/, /Documentos.*3/, /Cambios de salud.*3/, /Cambios de datos.*3/, /Peticiones de vínculo.*2/, /Bajas y borrado de datos.*3/, /Justificantes por revisar.*3/]);
  await expect(panel.getByRole("link")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Pendiente/ })).toBeFocused();

  await page.keyboard.press("Enter");
  await panel.getByRole("link", { name: /Documentos/ }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Documentos" })).toBeVisible();
  await expect(panel).toBeHidden();
});

test("what a newer server asks for, and has no screen yet, is said too", async ({ page }) => {
  const areas = [{ key: "from-a-newer-server", count: 2, inbox: { name: "something", filter: {} } }];
  await page.route("**/v1/kraal/summary", (route) => route.fulfill({ json: { areas, unavailable: [], complete: true, generatedAt: "2026-11-05T10:00:00Z" } }));
  await open(page, "censo");
  await page.getByRole("button", { name: "Pendiente de tu decisión: 2" }).click();
  const panel = page.getByRole("dialog", { name: "Pendiente de tu decisión" });
  await expect(panel.getByRole("listitem")).toContainText("Aún no se puede responder desde aquí");
  await expect(panel.getByRole("link")).toHaveCount(0);
});

test("the menu and the bell ask for what is pending only once", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "inscripciones");
  await goToArea(page, "Documentos");
  await expect(waiting(page, "Lucía Herrero")).toBeVisible();
  expect(count(/kraal\/summary/)).toBe(1);
  expect(count(/kraal\/workspace/)).toBe(1);
});

const PROBLEMS: [Scenario, string, boolean][] = [
  ["error", "Algo ha fallado por nuestra parte.", true],
  ["offline", "No hay conexión.", true],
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
  await page.goto("/solicitudes/documentos");
  await expect(page.getByText("Sin conexión", { exact: true })).toBeVisible({ timeout: 10_000 });
  await page.unroute("**/fake/v1/**");
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(waiting(page, "Lucía Herrero")).toBeVisible();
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
