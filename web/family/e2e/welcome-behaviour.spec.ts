import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const loopTimes = (page: import("@playwright/test").Page) =>
  page.evaluate(() =>
    document
      .querySelector("[data-mosaic]")!
      .closest("button,div")!
      .getAnimations({ subtree: true })
      .filter((a) => (a as CSSAnimation).animationName !== "mosaic-entrada")
      .map((a) => Number(a.currentTime)),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
});

test("the mosaic is in the server HTML, at second 0, before any script runs", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("[data-tile]")).toHaveCount(14);
  await expect(page.locator(".mosaic-entrada")).toHaveCount(12);
  await context.close();
});

test("a tap pauses the loops where they are and another resumes them from there", async ({ page }) => {
  const mosaic = page.getByRole("button", { name: "Parar la animación" });
  await expect(mosaic).toBeVisible();
  await page.waitForTimeout(2500);
  await mosaic.click();
  const resume = page.getByRole("button", { name: "Reanudar la animación" });
  await expect(resume).toBeVisible();
  // The pause takes effect at the next frame: read once it has.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const before = await loopTimes(page);
  await page.waitForTimeout(800);
  expect(await loopTimes(page)).toEqual(before);
  await resume.click();
  await page.waitForTimeout(500);
  const after = await loopTimes(page);
  after.forEach((t, i) => {
    expect(t).toBeGreaterThan(before[i]!);
    expect(t - before[i]!).toBeLessThan(1500); // carries on, no jump
  });
});

test("React does not touch the DOM while the mosaic moves", async ({ page }) => {
  const mutations = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        const target = document.querySelector("main")!;
        const observer = new MutationObserver((list) => (count += list.length));
        observer.observe(target, { subtree: true, childList: true, attributes: true, characterData: true });
        setTimeout(() => {
          observer.disconnect();
          resolve(count);
        }, 3000);
      }),
  );
  expect(mutations).toBe(0);
});

test("with the tab hidden every animation stops, and resumes where it was", async ({ page }) => {
  await page.waitForTimeout(1500);
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  const states = await page.evaluate(() => document.getAnimations().map((a) => a.playState));
  expect(states.every((s) => s === "paused")).toBe(true);
  // A pause takes effect on the next frame (each animation's `ready`): from there on nothing may move.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.ready)));
  const before = await loopTimes(page);
  await page.waitForTimeout(600);
  expect(await loopTimes(page)).toEqual(before);
  await setHidden(false);
  await page.waitForTimeout(300);
  (await loopTimes(page)).forEach((t, i) => expect(t).toBeGreaterThan(before[i]!));
});

test("leaving the screen and coming back carries on where it was", async ({ page }) => {
  await page.waitForTimeout(3000);
  const before = await loopTimes(page);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/simulador\/proveedor/);
  await page.waitForTimeout(1000);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Parar la animación" })).toBeVisible();
  const after = await loopTimes(page);
  after.forEach((t, i) => {
    expect(t).toBeGreaterThanOrEqual(before[i]!);
    expect(t - before[i]!).toBeLessThan(800); // it did not run while away
  });
});

test("paused, it is still paused on coming back from the provider's pages", async ({ page }) => {
  await page.getByRole("button", { name: "Parar la animación" }).click();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/simulador\/proveedor/);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Reanudar la animación" })).toBeVisible();
  // As above: a pause takes effect on the next frame.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.ready)));
  const before = await loopTimes(page);
  await page.waitForTimeout(400);
  expect(await loopTimes(page)).toEqual(before);
});

test.describe("reduce motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no entrance and no loops: the resting state of second 1.4, and nothing to pause", async ({ page }) => {
    await expect(page.locator("[data-tile]")).toHaveCount(14);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expect(page.getByRole("button", { name: /animación/ })).toHaveCount(0);
    await expect(page).toHaveScreenshot("bienvenida-reducir-movimiento.png");
  });
});

test("navigation: Crear cuenta and Ya tengo cuenta, and the browser's back button", async ({ page }) => {
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await expect(page).toHaveURL(/\/simulador\/proveedor\?intento=entrar$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/simulador\/proveedor\?intento=crear$/);
  await page.getByRole("link", { name: "Volver a la app" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("keyboard only: tab to the mosaic, pause it, reach both buttons", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Parar la animación" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Reanudar la animación" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Crear cuenta" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Ya tengo cuenta" })).toBeFocused();
});

test("accessibility (axe)", async ({ page }) => {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("zoom is never blocked", async ({ page }) => {
  const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
  expect(viewport).not.toMatch(/maximum-scale|user-scalable/);
  expect(viewport).toContain("viewport-fit=cover");
});
