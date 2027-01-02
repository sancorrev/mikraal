import { expect, test } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, SCREEN_NAMES, tooSmallForAFinger, type ScreenName } from "./helpers";

const SIZES = {
  360: { width: 360, height: 800 },
  1200: { width: 1200, height: 900 },
  escritorio: { width: 1440, height: 1000 },
} as const;

/** The ones where most of the drawing is; the rest are looked at on the desktop and on a phone. */
const AT_1200: readonly ScreenName[] = ["inicio", "censo", "solicitudes", "inscripciones", "documentos", "salud", "datos", "educandos", "tutores", "vinculos", "ajustes", "revisiones", "pedir-revision", "revision", "tipos", "tipo", "tipo-nuevo", "texto", "actividades", "actividad", "actividad-espera", "actividad-nueva", "pagos", "justificantes", "cuota-nueva", "planes", "quien-ha-pagado-cuota", "pagos-de-una-persona", "ingresos-y-gastos", "pedidos", "pedido", "pedido-editar", "bajas", "dar-de-baja", "ronda", "ronda-nueva", "renovacion", "renovacion-secretaria", "tablon", "anuncio", "anuncio-nuevo", "avisos", "aviso", "aviso-nuevo", "galeria"];

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const name of SCREEN_NAMES) {
    for (const [size, viewport] of Object.entries(SIZES)) {
      if (size === "1200" && !AT_1200.includes(name)) continue;
      test(`${name} · ${size} · ${theme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.setViewportSize(viewport);
        await open(page, name);
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`, { fullPage: true });
      });
    }
  }
}

for (const name of ["inicio", "censo", "solicitudes", "inscripciones", "documentos", "salud", "datos", "educandos", "tutores", "vinculos", "ajustes", "revisiones", "pedir-revision", "revision", "tipos", "tipo", "tipo-nuevo", "texto", "actividades", "actividad", "actividad-espera", "actividad-nueva", "pagos", "justificantes", "cuota-nueva", "planes", "quien-ha-pagado-cuota", "pagos-de-una-persona", "ingresos-y-gastos", "pedidos", "pedido", "pedido-editar", "bajas", "dar-de-baja", "ronda", "ronda-nueva", "renovacion", "renovacion-secretaria", "tablon", "anuncio", "anuncio-nuevo", "avisos", "aviso", "aviso-nuevo", "galeria"] as const) {
  for (const size of ["360", "1200"] as const) {
    test(`${name} · ${size} · text at 200 %`, async ({ page }) => {
      await page.setViewportSize(SIZES[size]);
      await open(page, name);
      await enlargeText(page);
      await expectNoSidewaysScroll(page);
      await expect(page).toHaveScreenshot(`${name}-${size}-letra-200.png`, { fullPage: true });
    });
  }
}

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  test(`what opens on top · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "solicitudes");
    await page.getByRole("button", { name: /Pendiente de tu decisión/ }).click();
    await expect(page.getByRole("dialog", { name: "Pendiente de tu decisión" })).toBeVisible();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`campana-${theme}.png`);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /Lucía Herrero/ }).click();
    await expect(page).toHaveScreenshot(`comparador-${theme}.png`);
    await page.getByRole("button", { name: "Rechazar" }).click();
    await page.getByRole("button", { name: "Rechazar cambio" }).click();
    await expect(page.getByText("Escribe el motivo.")).toBeVisible();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`motivo-${theme}.png`);
  });

  test(`on a phone, menu, detail and reason · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize(SIZES[360]);
    await open(page, "solicitudes");
    await page.getByRole("button", { name: "Menú" }).click();
    await expect(page.getByRole("dialog", { name: "Menú" })).toBeVisible();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`menu-360-${theme}.png`);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /Lucía Herrero/ }).click();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`comparador-360-${theme}.png`, { fullPage: true });
    await page.getByRole("button", { name: "Rechazar" }).click();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`motivo-360-${theme}.png`);
  });
}

for (const width of [768, 1200, 1440]) {
  test(`the chips of the table never leave their column at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, "censo");
    for (const big of [false, true]) {
      if (big) await enlargeText(page);
      const outside = await page.locator('td:has([data-slot="status-chip"])').evaluateAll((cells) =>
        cells.filter((cell) => {
          const chip = cell.querySelector('[data-slot="status-chip"]')!.getBoundingClientRect();
          const box = cell.getBoundingClientRect();
          return chip.left < box.left || chip.right > box.right;
        }).length,
      );
      expect(outside).toBe(0);
    }
  });
}

test("at 1200 the whole table is in view, with no need to scroll it", async ({ page }) => {
  await page.setViewportSize(SIZES[1200]);
  await open(page, "censo");
  const region = page.getByRole("region", { name: "Educandos" });
  expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

// Each one on its own: a screen brings its day, and together they no longer fit in the time of one test.
for (const name of ["inicio", "censo", "solicitudes", "inscripciones", "lista-de-espera", "documentos", "salud", "datos", "educandos", "tutores", "vinculos", "ajustes", "revisiones", "pedir-revision", "revision", "tipos", "tipo", "tipo-nuevo", "tipo-editar", "texto", "version", "actividades", "actividad", "actividad-espera", "actividad-nueva", "actividad-editar", "ronda", "ronda-nueva", "renovacion", "renovacion-secretaria", "tablon", "anuncio", "anuncio-nuevo", "anuncio-editar", "avisos", "aviso", "aviso-nuevo"] as const)
  test(`${name}: everything that can be pressed takes 48 px or more of a finger, as in the app`, async ({ browser }) => {
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: SIZES[360] });
    const page = await context.newPage();
    await open(page, name);
    expect(await tooSmallForAFinger(page.locator("button, main a, nav a[href]"))).toEqual([]);
    await context.close();
  });
