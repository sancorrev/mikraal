import { expect, test, type Page } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, HEALTH_WORDS, open, recordRequests, simulate, watchForLeaks } from "./helpers";

// The least of the roster (03) that the health record (07) and the reviews (08) need.

const OPENINGS = /GET .*\/members\/.*\/health$/;
const rows = (page: Page) => page.getByRole("table", { name: "Educandos" }).locator("tbody").getByRole("row");
const block = (page: Page) => page.getByRole("region", { name: "Datos de salud" });
const opener = (page: Page) => block(page).getByRole("button", { name: "Abrir los datos de salud" });
const healthInView = async (page: Page) => HEALTH_WORDS.test((await page.locator("body").textContent()) ?? "");

async function record(page: Page, name: string) {
  await page.getByRole("link", { name: `Abrir ${name}` }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("looking for somebody, by name and by section, without leaving the name in the address", async ({ page }) => {
  await open(page, "educandos");
  await expect(rows(page)).toHaveCount(6);
  await page.getByRole("searchbox", { name: "Buscar por nombre" }).fill("lucia");
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/\/censo$/);
  await page.getByRole("button", { name: "Manada", exact: true }).click();
  await expect(page.getByText("Nadie coincide")).toBeVisible();
  await page.getByRole("searchbox").fill("");
  await expect(rows(page)).toHaveText([/Leo Castillo/, /Noa Ferrer/]);
});

test("the list says nothing about health", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  await expect(page.locator("main")).not.toContainText(/salud/i);
  expect(count(/health/)).toBe(0);
});

test("the record: their data, their guardians and what is waiting, and the health closed", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText(/11 feb 2014.*Tropa.*Calle del Olmo 14, 3\.º B/);
  const guardians = page.getByRole("region", { name: "Tutores" }).getByRole("listitem");
  await expect(guardians.nth(1)).toContainText(/Javier Herrero · Padre.*Invitación enviada.*Ver la ficha, Recibir avisos, Recoger/);
  await expect(page.getByRole("link", { name: "Ver el cambio de datos" })).toBeVisible();
  await expect(opener(page)).toBeVisible();
  await expect(block(page)).toContainText("Cada vez que los abras quedará registrado");
  expect(count(OPENINGS)).toBe(0);
  expect(await healthInView(page)).toBe(false);
});

test("opening the health is one reading: the approved version, with word of the change that waits", async ({ page, context }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await opener(page).dblclick();
  await expect(block(page)).toContainText("Has abierto datos de salud");
  await expect(block(page)).toContainText(/La familia envió un cambio el 31 oct 2026.*Lo que ves aquí es lo último aprobado/);
  await expect(block(page)).toContainText("1 cápsula");
  await expect(block(page)).not.toContainText("Calmazul");
  await expect(block(page)).toContainText(/Enfermedades o lesiones\s*Sin contestar/);
  await expect(block(page)).toContainText(/Dieta\s*No/);
  await context.setOffline(true);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(count(OPENINGS)).toBe(1);
  await page.getByRole("button", { name: "Cerrar los datos de salud" }).click();
  await expect(opener(page)).toBeVisible();
  expect(await healthInView(page)).toBe(false);
  await opener(page).click();
  await expect(block(page)).toContainText("Has abierto datos de salud");
  expect(count(OPENINGS)).toBe(2);
});

test("a record with nothing approved does not look like one that says «No»", async ({ page }) => {
  await open(page, "educandos");
  await record(page, "Iker Prieto");
  await opener(page).click();
  await expect(block(page)).toContainText("envió su primera ficha");
  await expect(block(page)).toContainText("Sin rellenar");
  await expect(block(page)).toContainText("No quiere decir que no haya nada que saber.");
});

test("it goes away with the page, and leaves nothing behind", async ({ page }) => {
  const leaks = watchForLeaks(page, HEALTH_WORDS);
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await opener(page).click();
  await expect(block(page)).toContainText("Macadamias");
  expect(await leaks()).toEqual([]);
  await page.getByRole("navigation", { name: "Ruta" }).getByRole("link", { name: "Censo" }).click();
  await record(page, "Leo Castillo");
  await expect(opener(page)).toBeVisible();
  expect(await healthInView(page)).toBe(false);
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Lucía Herrero" })).toBeVisible();
  await expect(opener(page)).toBeVisible();
  expect(await healthInView(page)).toBe(false);
  expect(await leaks()).toEqual([]);
});

for (const [persona, path] of [["secretary", "60"], ["scouter", "60"]] as const) {
  test(`${persona} reads who sees the health, and nothing is asked for`, async ({ page }) => {
    const count = recordRequests(page);
    await simulate(page, { persona });
    await page.goto(`/censo/0193f1a0-0000-7000-8000-0000000d00${path}`);
    await expect(block(page)).toContainText("Los ven la coordinación de Tropa y la de grupo.");
    await expect(block(page).getByRole("button")).toHaveCount(0);
    expect(count(/health/)).toBe(0);
  });
}

test("a section's coordination sees its own members only, not even another's with the address", async ({ page }) => {
  await simulate(page, { persona: "section-coordinator" });
  await open(page, "educandos");
  await expect(rows(page)).toHaveCount(2);
  await page.goto("/censo/0193f1a0-0000-7000-8000-0000000d0062");
  await expect(page.locator("main").getByRole("alert")).toContainText("No lo encontramos");
  await expect(page.getByText("Leo")).toHaveCount(0);
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of [["escritorio", { width: 1440, height: 1000 }], ["1200", { width: 1200, height: 900 }], ["360", { width: 360, height: 800 }]] as const) {
    test(`the record, closed and open · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await open(page, "educandos");
      await record(page, "Lucía Herrero");
      const look = async (name: string) => {
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`, { fullPage: true });
      };
      await look("ficha");
      await opener(page).click();
      await expect(block(page)).toContainText("Has abierto datos de salud");
      await look("ficha-salud");
    });
  }
}

test("the record with the text at 200 %, on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await opener(page).click();
  await expect(block(page)).toContainText("Has abierto datos de salud");
  await enlargeText(page);
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("ficha-salud-360-letra-200.png", { fullPage: true });
});
