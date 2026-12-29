import { expect, test, type Page } from "@playwright/test";
import { reachDetails } from "./account-helpers";

// /entrar, and 05 with the example data of docs/diseno/app/pantallas, as regression references.

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // The 120 ms colour changes, finished.
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

const screens: Record<string, (page: Page) => Promise<void>> = {
  // Without a drawing: the way to the provider's pages, which have 02 to 04 (e2e-real).
  entrar: async (page) => {
    await page.goto("/entrar");
  },
  "05-tus-datos": async (page) => {
    await page.goto("/");
    await reachDetails(page);
    await page.goto("/crear-cuenta/tus-datos");
    await page.getByLabel("Nombre").fill("Carla");
    await page.getByLabel("Apellidos").fill("Molina Ruiz");
    await page.getByLabel("Móvil").fill("600 000 000");
  },
};

for (const [name, open] of Object.entries(screens)) {
  test(`${name} at 390 × 844`, async ({ page }) => {
    await open(page);
    await settle(page);
    await expect(page).toHaveScreenshot(`${name}-390.png`);
  });

  for (const [size, viewport] of [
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
    // Nothing is cut sideways, and no button or option hides part of its text.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll("button, a")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    );
    expect(cut).toEqual([]);
  });
}

test("/entrar on a desktop: a 430 column on grey", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await screens.entrar!(page);
  await settle(page);
  await expect(page).toHaveScreenshot("entrar-escritorio.png");
});

test("05 · empty and with errors", async ({ page }) => {
  await page.goto("/");
  await reachDetails(page);
  await page.goto("/crear-cuenta/tus-datos");
  await settle(page);
  await expect(page).toHaveScreenshot("05-vacio.png");
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Falta este dato.").first()).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("05-error.png");
});
