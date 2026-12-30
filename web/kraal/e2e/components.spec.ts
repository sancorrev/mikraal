import { expect, test } from "@playwright/test";
import { chooseFilter, open } from "./helpers";

test("the table, only with the keyboard: select one, all, act and clear", async ({ page }) => {
  await open(page, "censo");
  const all = page.getByRole("checkbox", { name: "Seleccionar todo" });
  const mario = page.getByRole("checkbox", { name: "Seleccionar a Mario Herrero" });
  await expect(all).toHaveAttribute("aria-checked", "mixed");
  await mario.focus();
  await page.keyboard.press("Space");
  const bar = page.getByRole("group", { name: "Acciones para la selección" });
  await expect(bar).toContainText("4 educandos seleccionados");
  await all.focus();
  await page.keyboard.press("Space");
  await expect(bar).toContainText("8 educandos seleccionados");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Pedir documento" })).toBeFocused();
  await page.getByRole("button", { name: "Quitar la selección" }).press("Enter");
  await expect(bar).toBeHidden();
  await expect(all).toBeFocused();
});

test("only what is in view counts as selected when filtering", async ({ page }) => {
  await open(page, "censo");
  await chooseFilter(page, "Sección", "Tropa");
  await expect(page.getByRole("row")).toHaveCount(4);
  await expect(page.getByRole("group", { name: "Acciones para la selección" })).toContainText("1 educando seleccionado");
});

test("a chip is read as «Estado: …», whole even if it is cut", async ({ page }) => {
  await open(page, "censo");
  await expect(page.getByRole("cell", { name: "Estado: En revisión" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Estado: 3 de 4 · documento de identidad caducado" })).toBeVisible();
});

test("on a phone it is a list for a screen reader, with everything said without headers", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "censo");
  const people = page.getByRole("list", { name: "Educandos" }).getByRole("listitem");
  await expect(people).toHaveCount(8);
  await expect(people.filter({ hasText: "Daniel Ortega" })).toContainText(/Esculta.*Tutores: Rosa Sanz.*Estado: 2 de 4 · falta la autorización anual/);
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("the tray, only with the keyboard: reject with a reason and the next one opens", async ({ page }) => {
  await open(page, "solicitudes");
  await page.getByRole("button", { name: /Lucía Herrero/ }).focus();
  await page.keyboard.press("Enter");
  // Whoever goes through the list stays in it.
  await expect(page.getByRole("button", { name: /Lucía Herrero/ })).toBeFocused();
  await expect(page.getByRole("row", { name: /Domicilio/ })).toContainText("Cambia");
  await expect(page.getByRole("row", { name: /Teléfono/ })).toContainText("Sin cambios");
  await expect(page.getByRole("row", { name: /Colegio/ })).toContainText("Nuevo");

  await page.getByRole("button", { name: "Rechazar" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Rechazar el cambio de Lucía Herrero" });
  const reason = dialog.getByRole("textbox", { name: "Motivo" });
  await expect(reason).toBeFocused();
  await expect(reason).toHaveAccessibleDescription(/La familia leerá este texto/);
  await reason.fill("   ");
  await dialog.getByRole("button", { name: "Rechazar cambio" }).press("Enter");
  await expect(reason).toBeFocused();
  await expect(reason).toHaveAttribute("aria-invalid", "true");
  await expect(reason).toHaveAccessibleDescription(/Escribe el motivo/);
  await reason.fill("La calle no existe en Segovia.");
  await dialog.getByRole("button", { name: "Rechazar cambio" }).press("Enter");

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("region", { name: "Detalle: Iker Prieto" })).toBeFocused();
  await expect(page.getByRole("button", { name: /Lucía Herrero/ })).toHaveCount(0);
  for (const _ of [1, 2]) await page.getByRole("button", { name: "Aprobar cambio" }).press("Enter");
  await expect(page.getByText("No queda nada por revisar")).toBeVisible();
});

test("on a phone there is one thing at a time, and going back returns to the same row", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "solicitudes");
  const iker = page.getByRole("button", { name: /Iker Prieto/ });
  await iker.press("Enter");
  await expect(iker).toBeHidden();
  await expect(page.getByRole("region", { name: "Detalle: Iker Prieto" })).toBeFocused();
  await page.getByRole("button", { name: "Volver a la lista" }).press("Enter");
  await expect(iker).toBeFocused();
});

test("if rejecting fails, the dialog says why and keeps what was written", async ({ page }) => {
  await open(page, "galeria");
  const opener = page.getByRole("button", { name: "Rechazar solicitud" });
  await opener.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("No quedan plazas.");
  await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Otra persona del kraal ya ha decidido esta solicitud.");
  await expect(dialog.getByRole("textbox")).toHaveValue("No quedan plazas.");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(dialog.getByRole("textbox")).toHaveValue("");
});

test("the keyboard reaches everything in the gallery, always with a visible focus", async ({ page }) => {
  await open(page, "galeria");
  const expected = await page.locator('a[href], button:not([tabindex="-1"]), textarea, [tabindex="0"]').count();
  const reached = new Set<string>();
  for (let i = 0; i < expected; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { place: [...document.querySelectorAll("*")].indexOf(el), outline: getComputedStyle(el).outlineWidth };
    });
    expect(stop.outline).toBe("3px");
    reached.add(String(stop.place));
  }
  expect(reached.size).toBe(expected);
});
