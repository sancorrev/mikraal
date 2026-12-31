import { expect, test } from "@playwright/test";
import { areaPicker, chooseFilter, choices, expectNoAxeProblems, filter, goToArea, open, openAreas, simulate, waiting, type ScreenName } from "./helpers";

// One control for each thing to choose by (S420): the choices are only in view while choosing.

const CONTROLS: readonly [ScreenName, readonly string[]][] = [
  ["inscripciones", ["Tipo de solicitud", "Sección"]],
  ["lista-de-espera", ["Tipo de solicitud", "Sección"]],
  ["documentos", ["Tipo de solicitud", "Sección", "Documento"]],
  ["salud", ["Tipo de solicitud", "Sección"]],
  ["datos", ["Tipo de solicitud", "Sección"]],
  ["vinculos", ["Tipo de solicitud"]],
  ["educandos", ["Sección", "Documentación pendiente"]],
  ["tutores", ["Estado de la app"]],
  ["tipos", ["Archivados"]],
  ["revision", ["Sección"]],
  ["texto", ["Idioma", "Quién lo lee"]],
];
for (const [name, controls] of CONTROLS) {
  test(`${name}: as many controls as things to choose by`, async ({ page }) => {
    await open(page, name);
    await expect(page.locator("main [data-slot=toolbar]").locator("button")).toHaveText(controls.map((label) => new RegExp(`^${label}`)));
  });
}

test("a filter, only with the keyboard: it says what is chosen, and the focus returns to it", async ({ page }) => {
  await open(page, "educandos");
  const section = filter(page, "Sección");
  await expect(section).toHaveText(/Todas$/);
  await section.focus();
  await page.keyboard.press("Enter");
  const sections = choices(page, "Sección");
  await expect(sections).toHaveText(["Todas", "Tropa", "Manada", "Castores", "Clan"]);
  await expect(sections.first()).toBeFocused();
  await expect(sections.first()).toHaveAttribute("aria-current", "true");
  for (const key of ["End", "ArrowDown", "ArrowUp", "ArrowUp"]) await page.keyboard.press(key);
  await expect(sections.filter({ hasText: "Manada" })).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(section).toBeFocused();
  await expect(section).toHaveText(/Manada$/);
  await expect(page.getByText("2 educandos", { exact: true }).last()).toBeVisible();
  // It opens where it was, and leaving it changes nothing.
  await page.keyboard.press("Enter");
  await expect(sections.filter({ hasText: "Manada" })).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await expect(section).toBeFocused();
  await expect(section).toHaveText(/Manada$/);
});

test("what is only on or off is one button, and adds up with the others", async ({ page }) => {
  await open(page, "educandos");
  const rows = page.getByRole("table", { name: "Educandos" }).locator("tbody").getByRole("row");
  const pending = page.getByRole("button", { name: /^Documentación pendiente/ });
  await expect(pending).toHaveAttribute("aria-pressed", "false");
  await pending.click();
  await expect(pending).toHaveAttribute("aria-pressed", "true");
  await expect(rows).toHaveCount(4);
  await chooseFilter(page, "Sección", "Manada");
  await expect(rows).toHaveText([/Leo Castillo/]);
  await pending.click();
  await expect(rows).toHaveCount(2);
});

test("two filters over the same tray, and the kind of request keeps its count", async ({ page }) => {
  await open(page, "documentos");
  await chooseFilter(page, "Documento", "Tarjeta sanitaria");
  await expect(waiting(page, "Iker Prieto")).toHaveCount(0);
  await chooseFilter(page, "Sección", "Manada");
  await expect(waiting(page, "Lucía Herrero")).toHaveCount(0);
  await expect(waiting(page, "Leo Castillo")).toBeVisible();
  await expect(areaPicker(page)).toHaveText(/Documentos\s*3$/);
});

test("the kinds of request: how many wait in each one, which is on screen, and the way to the others", async ({ page }) => {
  await open(page, "documentos");
  const areas = await openAreas(page);
  await expect(areas).toHaveText([/Inscripciones\s*5/, /Lista de espera\s*2/, /Documentos\s*3/, /Cambios de salud\s*3/, /Cambios de datos\s*3/, /Peticiones de vínculo\s*2/, /Bajas y borrado de datos\s*3/]);
  await expect(areas.and(page.locator("[aria-current=page]"))).toHaveText(/Documentos/);
  await page.keyboard.press("Escape");
  await expect(areaPicker(page)).toBeFocused();
  await goToArea(page, "Cambios de datos");
  await expect(page.getByRole("heading", { level: 1, name: "Cambios de datos" })).toBeVisible();
  await expect(areas).toHaveCount(0);
  await expect(areaPicker(page)).toHaveText(/Cambios de datos\s*3$/);
});

test("with the address of a kind of request that is not theirs, there is still the way to their own", async ({ page }) => {
  await simulate(page, { persona: "secretary" });
  await page.goto("/solicitudes/inscripciones");
  await expect(areaPicker(page)).toHaveText(/Elegir$/);
  await goToArea(page, "Documentos");
  await expect(waiting(page, "Iker Prieto")).toBeVisible();
});

test("with no choice there is no control", async ({ page }) => {
  await simulate(page, { persona: "section-coordinator" });
  await open(page, "educandos");
  await expect(filter(page, "Sección")).toHaveCount(0);
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of [["escritorio", { width: 1440, height: 900 }], ["360", { width: 360, height: 800 }]] as const) {
    test(`open lists · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await open(page, "documentos");
      await openAreas(page);
      await expectNoAxeProblems(page);
      await expect(page).toHaveScreenshot(`tipos-de-solicitud-${size}-${theme}.png`);
      await open(page, "tutores");
      await filter(page, "Estado de la app").click();
      await expect(choices(page, "Estado de la app").filter({ hasText: "Sin invitar" })).toBeVisible();
      await expectNoAxeProblems(page);
      await expect(page).toHaveScreenshot(`filtro-abierto-${size}-${theme}.png`);
    });
  }
}
