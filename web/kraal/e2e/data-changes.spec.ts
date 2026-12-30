import { expect, test, type Page } from "@playwright/test";
import { areaPicker, chooseFilter, enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, openAreas, recordRequests, simulate, waiting } from "./helpers";

// Package 08, from the side of the kraal.

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name: `Cambio de datos de ${name}` });
async function review(page: Page, name: string) {
  await waiting(page, name).click();
  await expect(heading(page, name)).toBeVisible();
}
const resolution = /POST .*\/data-change-requests\/.*\/resolve$/;

test("if the record changed meanwhile, the three values are in view and it is said", async ({ page }) => {
  await open(page, "datos");
  await review(page, "Lucía Herrero");
  await expect(page.getByRole("columnheader")).toHaveText(["Dato", "Lo que vio la familia", "Valor actual", "Valor propuesto"]);
  await expect(page.getByRole("row", { name: /^Domicilio/ })).toContainText(/Ha cambiado entretanto.*2\.º A.*3\.º B.*Paseo de los Tilos 8/);
  await expect(page.getByText(/Compara los tres valores/)).toBeVisible();
});

test("if it did not, two values are enough", async ({ page }) => {
  await open(page, "datos");
  await review(page, "Leo Castillo");
  await expect(page.getByRole("columnheader")).toHaveText(["Dato", "Valor actual", "Valor propuesto"]);
  await expect(page.getByRole("row", { name: /^Colegio/ })).toContainText(/Cambia.*San Isidro.*Los Almendros/);
  // With a single field there are no parts to approve.
  await expect(page.getByRole("button", { name: "Ajustar y aprobar" })).toHaveCount(0);
});

test("a birth date outside the ages of the section is warned about, and nobody is moved", async ({ page }) => {
  await open(page, "datos");
  await review(page, "Iker Prieto");
  await expect(page.getByText(/queda fuera de las edades de su sección. Nadie cambia de sección solo/)).toBeVisible();
});

test("approving a part: each field that is not approved needs its reason, which the family reads", async ({ page }) => {
  await open(page, "datos");
  await review(page, "Lucía Herrero");
  await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Ajustar y aprobar" });
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("Lo has dejado todo marcado.");
  await dialog.getByRole("checkbox", { name: /Teléfono/ }).click();
  await confirm.click();
  const reason = dialog.getByRole("textbox", { name: "Motivo para no aprobar Teléfono" });
  await expect(reason).toBeFocused();
  await expect(dialog.getByText("Escribe el motivo.")).toBeVisible();
  await expect(dialog.getByText("La familia leerá este texto tal como lo escribas.")).toBeVisible();
  await dialog.getByRole("checkbox", { name: /Domicilio/ }).click();
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("No has dejado nada marcado.");
  await dialog.getByRole("checkbox", { name: /Domicilio/ }).click();
  await reason.fill("Ese teléfono es el de su madre.");
  const sent = page.waitForRequest(/resolve/);
  await confirm.click();
  expect((await sent).postDataJSON()).toEqual({
    decisions: [
      { field: "address", decision: "approve" },
      { field: "phone", decision: "reject", reason: "Ese teléfono es el de su madre." },
    ],
  });
  await expect(page.getByText("Aprobada una parte del cambio de datos de Lucía Herrero.")).toBeVisible();
  await expect(heading(page, "Iker Prieto")).toBeVisible();
});

test("a resolved one says who, when, what was decided and the reasons", async ({ page }) => {
  await open(page, "datos");
  await review(page, "Lucía Herrero");
  const address = page.url();
  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.getByRole("textbox", { name: "Motivo" }).fill("Falta el empadronamiento.");
  await page.getByRole("button", { name: "Rechazar cambio" }).click();
  await expect(page.getByText("Rechazado el cambio de datos de Lucía Herrero.")).toBeVisible();
  await page.goto(address);
  await expect(page.getByText(/^Marta Ibáñez ya rechazó este cambio el /)).toBeVisible();
  await expect(page.getByRole("group", { name: "Lo lee la familia" })).toContainText("Falta el empadronamiento.");
  await expect(page.getByRole("button", { name: "Aprobar cambio" })).toHaveCount(0);
});

test("approving goes to the next one, says it, lowers the counts, and a double press sends it once", async ({ page }) => {
  await open(page, "datos");
  const count = recordRequests(page);
  await review(page, "Lucía Herrero");
  await page.getByRole("button", { name: "Aprobar cambio" }).dblclick();
  await expect(page.getByText("Aprobado el cambio de datos de Lucía Herrero.")).toBeVisible();
  expect(count(resolution)).toBe(1);
  await expect(heading(page, "Iker Prieto")).toBeVisible();
  await expect(page.locator(":focus")).toContainText("Iker Prieto");
  await expect(areaPicker(page)).toHaveText(/Cambios de datos\s*2$/);
});

test("if somebody resolves it first, it says who in the dialog, keeps what was written and goes on", async ({ page }) => {
  await open(page, "datos");
  await review(page, "Lucía Herrero");
  await simulate(page, { scenario: "overtaken" });
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  const reason = dialog.getByRole("textbox", { name: "Motivo" });
  await reason.fill("Falta el piso.");
  await dialog.getByRole("button", { name: "Rechazar cambio" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Pablo Ruiz ya aprobó este cambio el");
  await expect(reason).toHaveValue("Falta el piso.");
  await dialog.getByRole("button", { name: "Seguir" }).click();
  await expect(heading(page, "Iker Prieto")).toBeVisible();
  await page.getByRole("button", { name: "Aprobar cambio" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pablo Ruiz ya aprobó este cambio" })).toBeVisible();
});

test("the filter by section, and only for whoever answers them", async ({ page }) => {
  await open(page, "datos");
  await chooseFilter(page, "Sección", "Manada");
  await expect(waiting(page, "Leo Castillo")).toBeVisible();
  await expect(waiting(page, "Lucía Herrero")).toHaveCount(0);
  await simulate(page, { persona: "section-coordinator" });
  await page.goto("/solicitudes/documentos");
  await expect(waiting(page, "Lucía Herrero")).toBeVisible();
  await expect((await openAreas(page)).filter({ hasText: "Cambios de datos" })).toHaveCount(0);
});

test("all of it with the keyboard, and the focus returns where it was", async ({ page }) => {
  await open(page, "datos");
  await waiting(page, "Lucía Herrero").focus();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Lucía Herrero")).toBeVisible();
  const adjust = page.getByRole("button", { name: "Ajustar y aprobar" });
  await adjust.focus();
  await page.keyboard.press("Enter");
  const phone = page.getByRole("checkbox", { name: /Teléfono/ });
  await phone.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Es el de su madre.");
  await page.keyboard.press("Escape");
  await expect(adjust).toBeFocused();
  await page.keyboard.press("Enter");
  // Nothing written for one stays for the next time.
  await expect(phone).toBeChecked();
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of [["escritorio", { width: 1440, height: 1000 }], ["1200", { width: 1200, height: 900 }], ["360", { width: 360, height: 800 }]] as const) {
    test(`detail and part · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await open(page, "datos");
      await review(page, "Lucía Herrero");
      const look = async (name: string, fullPage: boolean) => {
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`, { fullPage });
      };
      await look("datos-revisar", true);
      await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
      await page.getByRole("checkbox", { name: /Teléfono/ }).click();
      await look("datos-ajustar", false);
    });
  }
}

test("the three values with the text at 200 %, on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "datos");
  await review(page, "Lucía Herrero");
  await enlargeText(page);
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("datos-revisar-360-letra-200.png", { fullPage: true });
});
