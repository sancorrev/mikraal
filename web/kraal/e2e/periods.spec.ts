import { expect, test, type Page } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, recordRequests, simulate } from "./helpers";

// Package 08, from the group's side: asking the families to review their data and following how it goes.

const dialog = (page: Page) => page.getByRole("dialog");
const answered = (page: Page) => page.getByRole("region", { name: /^Han respondido/ }).getByRole("listitem");
const missing = (page: Page) => page.getByRole("region", { name: /^Faltan por responder/ }).getByRole("listitem");
const said = (page: Page, name: string, block: string) =>
  answered(page).filter({ hasText: name }).locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${block}$`) }) }).locator("dd");
const ask = (page: Page) => page.getByRole("button", { name: "Pedir la revisión", exact: true });

async function fill(page: Page, message: string) {
  await page.getByLabel("Último día para responder").fill(await tomorrow(page));
  await page.getByLabel("Mensaje para las familias").fill(message);
}
const tomorrow = (page: Page) => page.evaluate(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));

test("asking for a review: sections, day, message, what the family gets, and who is missing", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  await page.getByRole("link", { name: "Pedir que revisen sus datos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pedir que revisen sus datos" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Todas las secciones" }).click();
  await ask(page).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Marca al menos una sección.");
  await expect(page.getByRole("checkbox", { name: "Todas las secciones" })).toBeFocused();
  await page.getByRole("checkbox", { name: "Tropa" }).click();
  await ask(page).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Pon el último día para responder.");
  await fill(page, "Comprobad los teléfonos.");
  const preview = page.getByRole("region", { name: "Lo que recibirá la familia" });
  await expect(preview).toContainText("Mensaje de Brezo 214Comprobad los teléfonos.");
  await expect(preview).toContainText("El Brezo 214 os pide que reviséis los datos de vuestra familia");
  await ask(page).click();
  await expect(dialog(page)).toContainText("Les llegará ahora a las familias de Tropa.");
  expect(count(/POST .*update-periods$/)).toBe(0);
  await ask(page).dblclick();
  await expect(page.getByRole("heading", { level: 1, name: "Tropa" })).toBeVisible();
  expect(count(/POST .*update-periods$/)).toBe(1);
  await expect(missing(page)).toHaveText([/Lucía Herrero/, /Iker Prieto/]);
  await expect(page.getByText("Todavía no ha respondido nadie.")).toBeVisible();
});

test("who has answered and what they said: «Sin rellenar» is not «Sigue igual»", async ({ page }) => {
  await open(page, "revision");
  await expect(answered(page)).toHaveCount(3);
  await expect(said(page, "Lucía Herrero", "Datos")).toContainText("Ha cambiado");
  await expect(said(page, "Sofía Navarro", "Salud")).toContainText("Sigue igual");
  await expect(said(page, "Noa Ferrer", "Salud")).toHaveText("Sin rellenar");
  // The mark of what has no answer, not the one of what is right.
  await expect(said(page, "Noa Ferrer", "Salud").locator("svg.lucide-circle-dashed")).toBeVisible();
  await expect(said(page, "Sofía Navarro", "Salud").locator("svg.lucide-circle-dashed")).toHaveCount(0);
  await expect(missing(page)).toHaveText([/Iker Prieto.*Último recordatorio: 31 oct 2026/, /Leo Castillo.*Sin recordatorios/, /Vega Montes/]);
});

test("whoever does not see the health reads nothing about it", async ({ page }) => {
  await simulate(page, { persona: "secretary" });
  await open(page, "revision");
  await expect(answered(page)).toHaveCount(3);
  await expect(page.locator("main")).not.toContainText("Sin rellenar");
  await expect(page.locator("main").locator("dt", { hasText: "Salud" })).toHaveCount(0);
});

test("reminding whoever is missing, once a day", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "revision");
  await page.getByRole("button", { name: "Recordar a 2 familias" }).click();
  await expect(dialog(page)).toContainText("Como mucho, uno al día.");
  await dialog(page).getByRole("button", { name: "Enviar recordatorio" }).dblclick();
  await expect(page.locator("main").getByRole("status")).toContainText("Recordatorio enviado. Correos: 2.");
  await expect(page.getByText("Hoy no se puede recordar a nadie más")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Recordar a/ })).toHaveCount(0);
  expect(count(/POST .*remind$/)).toBe(1);
});

test("closing it before the last day keeps what was answered", async ({ page }) => {
  await open(page, "revision");
  await page.getByRole("button", { name: "Cerrar la revisión" }).click();
  await expect(dialog(page)).toContainText("no se puede volver a abrir");
  await dialog(page).getByRole("button", { name: "Cerrar la revisión" }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("Revisión cerrada.");
  await expect(page.getByText(/^Se cerró el/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Recordar|Cerrar la revisión/ })).toHaveCount(0);
  await expect(answered(page)).toHaveCount(3);
});

test("somebody closed it meanwhile: it is said, and the page is brought up to date", async ({ page }) => {
  await open(page, "revision");
  await simulate(page, { scenario: "overtaken" });
  await page.getByRole("button", { name: "Recordar a 2 familias" }).click();
  await dialog(page).getByRole("button", { name: "Enviar recordatorio" }).click();
  await expect(dialog(page)).toContainText("Esta revisión ya se ha cerrado.");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText(/^Se cerró el/)).toBeVisible();
});

test("without a connection, what was written stays and the same review is sent", async ({ page, context }) => {
  await open(page, "pedir-revision");
  await fill(page, "Hola a todas las familias.");
  await ask(page).click();
  await context.setOffline(true);
  await ask(page).click();
  await expect(dialog(page).getByRole("alert")).toBeVisible();
  await context.setOffline(false);
  await ask(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Todas las secciones" })).toBeVisible();
  await expect(page.getByText("Hola a todas las familias.")).toBeVisible();
});

test("whoever does not manage them is not offered them, nor with the address", async ({ page }) => {
  await simulate(page, { persona: "section-coordinator" });
  await open(page, "educandos");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main").getByRole("link", { name: /revis/i })).toHaveCount(0);
  for (const path of ["", "/nueva", "/0193f1a0-0000-7000-8000-0000000eb001"]) {
    await page.goto(`/censo/revisiones${path}`);
    await expect(page.locator("main").getByRole("alert")).toBeVisible();
    await expect(page.locator("main").getByRole("textbox")).toHaveCount(0);
  }
});

for (const scheme of ["light", "dark"] as const) {
  test(`the confirmations · ${scheme}`, async ({ page }) => {
    const theme = scheme === "light" ? "claro" : "oscuro";
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "revision");
    await page.getByRole("button", { name: /^Recordar a/ }).click();
    await expect(dialog(page)).toBeVisible();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`revision-recordar-${theme}.png`);
  });
}

test("the follow-up with the text at 200 %, on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "revision");
  await enlargeText(page);
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("revision-360-letra-200.png", { fullPage: true });
});
