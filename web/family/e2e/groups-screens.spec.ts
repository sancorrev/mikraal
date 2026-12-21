import { expect, test, type Page } from "@playwright/test";
import { BREZO, BREZO_ALTO, setScenario, signedIn } from "./account-helpers";

// 06 and 07 with the example data of docs/diseno/app/pantallas, as regression references.
async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

const screens: Record<string, (page: Page) => Promise<void>> = {
  "06-buscar-grupo": async (page) => {
    await page.goto("/buscar-grupo");
    await page.getByLabel("Nombre o municipio").fill("Brezo");
    await expect(page.getByText("Brezo Alto 61")).toBeVisible();
  },
  "07-ficha-grupo": async (page) => {
    await page.goto(`/grupos/${BREZO}`);
    await expect(page.getByText("Ardillas")).toBeVisible();
  },
};

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await signedIn(page);
});

for (const [name, open] of Object.entries(screens)) {
  for (const [size, viewport] of [
    ["390", { width: 390, height: 844 }],
    ["360", { width: 360, height: 740 }],
    ["430", { width: 430, height: 932 }],
  ] as const) {
    test(`${name} at ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page);
      await settle(page);
      await expect(page).toHaveScreenshot(`${name}-${size}.png`);
    });
  }

  test(`${name} with text at 200 %`, async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await settle(page);
    await expect(page).toHaveScreenshot(`${name}-letra-200.png`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page).toHaveScreenshot(`${name}-letra-200-final.png`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll("button, a, li, li span")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    );
    expect(cut).toEqual([]);
  });
}

test("06 · before writing", async ({ page }) => {
  await page.goto("/buscar-grupo");
  await expect(page.getByText("Escribe al menos tres letras", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("06-vacio.png");
});

test("06 · searching", async ({ page }) => {
  await setScenario(page, "lento");
  await page.goto("/buscar-grupo");
  await page.getByLabel("Nombre o municipio").fill("Brezo");
  await expect(page.getByText("Buscando…")).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page).toHaveScreenshot("06-buscando.png");
});

test("06 · no results", async ({ page }) => {
  await page.goto("/buscar-grupo");
  await page.getByLabel("Nombre o municipio").fill("Zarzamora");
  await expect(page.getByText("Puede que tu grupo no use mikraal", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("06-sin-resultados.png");
});

test("06 · offline", async ({ page, context }) => {
  await page.goto("/buscar-grupo");
  await settle(page);
  await context.setOffline(true);
  await page.getByLabel("Nombre o municipio").fill("Brezo");
  await expect(page.getByText("No hay conexión.", { exact: false })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page).toHaveScreenshot("06-sin-conexion.png");
  await context.setOffline(false);
});

test("07 · enrollment closed", async ({ page }) => {
  await page.goto(`/grupos/${BREZO_ALTO}`);
  await expect(page.getByText("Tropa")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("07-plazo-cerrado.png");
});

test("07 · error", async ({ page }) => {
  await setScenario(page, "error");
  await page.goto(`/grupos/${BREZO}`);
  await expect(page.getByText("Algo ha fallado", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("07-error.png");
});

test("07 on a desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await screens["07-ficha-grupo"]!(page);
  await settle(page);
  await expect(page).toHaveScreenshot("07-ficha-grupo-escritorio.png");
});
