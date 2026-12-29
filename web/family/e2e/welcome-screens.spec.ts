import { expect, test } from "@playwright/test";
import { freezeAt } from "./helpers";

// The twelve instants of docs/diseno/app/animacion/fotogramas.png, as regression references.
const INSTANTS = [0, 0.2, 0.45, 1.4, 2.1, 2.6, 3.9, 5.6, 7, 10.4, 12.2, 15];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
});

for (const s of INSTANTS) {
  test(`mosaic at ${s} s`, async ({ page }) => {
    await freezeAt(page, s);
    await expect(page).toHaveScreenshot(`mosaico-${String(s).replace(".", "_")}.png`, {
      clip: { x: 0, y: 0, width: 390, height: 488 },
    });
  });
}

test("welcome at 390 × 844", async ({ page }) => {
  await freezeAt(page, 1.4);
  await expect(page).toHaveScreenshot("bienvenida-390.png");
});

for (const [name, size] of [
  ["360", { width: 360, height: 740 }],
  ["430", { width: 430, height: 932 }],
  ["baja", { width: 390, height: 600 }],
  ["escritorio", { width: 1280, height: 860 }],
] as const) {
  test(`welcome at ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await freezeAt(page, 1.4);
    await expect(page).toHaveScreenshot(`bienvenida-${name}.png`);
    // The buttons are never cut: rows of the mosaic go first.
    const button = await page.getByRole("button", { name: "Ya tengo cuenta" }).boundingBox();
    expect(button!.y + button!.height).toBeLessThanOrEqual(size.height);
  });
}

test("welcome with text at 200 %", async ({ page }) => {
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await freezeAt(page, 1.4);
  await expect(page).toHaveScreenshot("bienvenida-letra-200.png");
  const button = await page.getByRole("button", { name: "Ya tengo cuenta" }).boundingBox();
  expect(button!.y + button!.height).toBeLessThanOrEqual(844);
});
