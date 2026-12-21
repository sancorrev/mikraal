import { expect, test, type Page } from "@playwright/test";
import { CODE, DEMO_EMAIL, reachDetails, setScenario, startSignUp } from "./account-helpers";

// Screens 02 to 05 with the example data of docs/diseno/app/pantallas, as regression references.
const PASSWORD = "botas con barro";

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // The 120 ms colour changes, finished.
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

const screens: Record<string, (page: Page) => Promise<void>> = {
  "02-iniciar-sesion": async (page) => {
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(DEMO_EMAIL);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  },
  "03-crear-cuenta": async (page) => {
    await page.goto("/crear-cuenta");
    await page.getByLabel("Correo").fill(DEMO_EMAIL);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  },
  "04-codigo-correo": async (page) => {
    await page.goto("/");
    const state = await startSignUp(page, DEMO_EMAIL);
    // The countdown stays at 0:45.
    await page.clock.setFixedTime(Date.parse(state.resendAvailableAt) - 45_000);
    await page.goto("/crear-cuenta/codigo");
    await expect(page.getByText(DEMO_EMAIL)).toBeVisible();
    await page.getByLabel("Código de seis cifras").fill(CODE.slice(0, 3));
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
    // 04 keeps its focus: the lila box is part of the drawing.
    if (name.startsWith("04")) await page.waitForLoadState("networkidle");
    else await settle(page);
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

test("02 on a desktop: a 430 column on grey", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await screens["02-iniciar-sesion"]!(page);
  await settle(page);
  await expect(page).toHaveScreenshot("02-iniciar-sesion-escritorio.png");
});

test("02 · error: wrong pair", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill("nadie@example.com");
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("02-error.png");
});

test("02 · loading", async ({ page }) => {
  await page.goto("/");
  await setScenario(page, "lento");
  await screens["02-iniciar-sesion"]!(page);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Un momento…" })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page).toHaveScreenshot("02-cargando.png");
});

test("03 · errors on the fields", async ({ page }) => {
  await page.goto("/crear-cuenta");
  await page.getByLabel("Correo").fill("carla.molina");
  await page.getByLabel("Contraseña", { exact: true }).fill("corta");
  await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
  await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Tiene que tener al menos 12 caracteres.")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("03-error.png");
});

test("03 · offline", async ({ page, context }) => {
  await screens["03-crear-cuenta"]!(page);
  await settle(page);
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión.", { exact: false })).toBeVisible();
  await expect(page).toHaveScreenshot("03-sin-conexion.png");
  await context.setOffline(false);
});

test("04 · wrong code", async ({ page }) => {
  await page.goto("/");
  const state = await startSignUp(page, DEMO_EMAIL);
  await page.clock.setFixedTime(Date.parse(state.resendAvailableAt) - 45_000);
  await page.goto("/crear-cuenta/codigo");
  await expect(page.getByText(DEMO_EMAIL)).toBeVisible();
  await page.getByLabel("Código de seis cifras").fill("000000");
  await expect(page.getByText("Ese código no es el correcto", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("04-error.png");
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
