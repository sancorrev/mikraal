import { expect, test, type Page } from "@playwright/test";
import { simulate } from "./helpers";

const mosaic = (page: Page) => page.locator("[data-slot=mosaic]").filter({ visible: true });
/** What the loops are doing: the entrance ends by itself and the colour of the button is not the mosaic, so they do not count. */
const loops = (page: Page) =>
  mosaic(page).evaluate((element) => [
    ...new Set(
      element
        .getAnimations({ subtree: true })
        .filter((one) => one instanceof CSSAnimation && one.animationName !== "mosaic-entrada")
        .map((one) => one.playState),
    ),
  ]);

test("the mosaic of the door moves, and its button stops it and starts it again", async ({ page }) => {
  await simulate(page, { scenario: "signed-out" });
  await page.goto("/");
  await expect(mosaic(page)).toHaveCount(1);
  expect(await loops(page)).toEqual(["running"]);
  await page.getByRole("button", { name: "Parar la animación" }).click();
  expect(await loops(page)).toEqual(["paused"]);
  await page.getByRole("button", { name: "Reanudar la animación" }).click();
  expect(await loops(page)).toEqual(["running"]);
});

test("the way in is reached before the button of the mosaic", async ({ page }) => {
  await simulate(page, { scenario: "signed-out" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Parar la animación" })).toBeFocused();
});

test("with reduced motion nothing moves and there is nothing to stop", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await simulate(page, { scenario: "session-ended" });
  await page.goto("/");
  await expect(mosaic(page)).toHaveCount(1);
  expect(await loops(page)).toEqual([]);
  await expect(page.getByRole("button", { name: "Parar la animación" })).toHaveCount(0);
});

test("it is a band at the foot, from side to side and never the largest thing on the screen", async ({ page }) => {
  await simulate(page, { scenario: "signed-out" });
  for (const [width, height] of [[360, 740], [768, 1024], [1200, 700], [1440, 840], [2560, 1300]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(mosaic(page)).toHaveCount(1);
    const band = (await mosaic(page).boundingBox())!;
    expect([band.x, band.width, band.y + band.height]).toEqual([0, width, height]);
    expect(band.height).toBeLessThan(height * 0.15);
    // Its tiles fill it: the row is at least as wide as the screen, and no tile is cut at the top or at the foot.
    const tile = (await mosaic(page).locator("svg svg").last().locator("rect").boundingBox())!;
    expect(tile.width * 20).toBeGreaterThanOrEqual(width);
    expect(Math.abs(tile.height / 1.03 - band.height)).toBeLessThan(2);
  }
});

test("on a phone it never pushes the way in out of the screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await simulate(page, { scenario: "signed-out" });
  await page.goto("/");
  await expect(mosaic(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeInViewport({ ratio: 1 });
});
