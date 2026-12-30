import { expect, test, type Page } from "@playwright/test";
import { chooseFilter, enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, filter, open, recordRequests, simulate, TYPES } from "./helpers";

// Packages 05 and 06, from the group's side: what is asked of the families and the texts they sign.

const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row", { name: new RegExp(name) });
const alert = (page: Page) => page.locator("main").getByRole("alert").filter({ hasText: /\S/ });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const text = (page: Page) => page.locator("main").getByRole("textbox");
const preview = (page: Page) => page.getByRole("region", { name: "Cómo lo lee la familia" });
const chip = (page: Page, name: string) => page.locator("main").getByRole("button", { name, exact: true });
const publish = (page: Page) => page.locator("main").getByRole("button", { name: "Publicar", exact: true });
const WORDINGS = ["Tutor de un menor", "Mayor de edad", "En nombre de un mayor de edad"];

/** Leaves by a link of the page, as a person does: nothing is reloaded. */
const goTo = (page: Page, name: string) => page.getByRole("navigation", { name: "Ruta" }).getByRole("link", { name }).click();

async function write(page: Page, words: string) {
  for (const wording of WORDINGS) {
    await chooseFilter(page, "Quién lo lee", wording);
    await text(page).fill(`${words} · ${wording}`);
  }
}

test("the list tells apart what the families do not see yet, and the archived ones", async ({ page }) => {
  await open(page, "tipos");
  await expect(row(page, "Normas del grupo")).toContainText("Sin texto: no se ve");
  await expect(row(page, "Derechos de imagen")).toContainText("Versión 2 publicada");
  await expect(row(page, "Tarjeta sanitaria")).toContainText("Médico");
  await expect(row(page, "Autorización de transporte")).toHaveCount(0);
  await chip(page, "Archivados 1").click();
  await expect(row(page, "Autorización de transporte")).toContainText("Tropa");
  await expect(row(page, "Normas del grupo")).toHaveCount(0);
});

test("creating one to deliver: what is missing, no secretary for what is medical, and once", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "tipos");
  await page.getByRole("link", { name: "Crear documento" }).click();
  const create = chip(page, "Crear documento");
  await create.click();
  await expect(alert(page)).toHaveText("Escribe el nombre.");
  await expect(page.getByLabel("Nombre")).toBeFocused();
  await page.getByLabel("Nombre").fill("Informe de alergias");
  await create.click();
  await expect(alert(page)).toHaveText("Escribe la explicación.");
  await page.getByLabel("Explicación para la familia").fill("Para la cocina del campamento.");
  await chip(page, "Médico").click();
  await expect(page.getByLabel("Quién lo revisa").locator("option")).toHaveText(["Coordinación de su sección", "Coordinación de grupo"]);
  await expect(page.getByText("La secretaría no puede ver documentos médicos.")).toBeVisible();
  await page.getByRole("checkbox", { name: "Todas las secciones" }).click();
  await create.click();
  await expect(alert(page)).toHaveText("Marca al menos una sección.");
  await page.getByRole("checkbox", { name: "Tropa" }).click();
  await create.click();
  await expect(dialog(page)).toContainText("Se pedirá ahora a las familias. Para: Tropa.");
  expect(count(/POST .*document-types$/)).toBe(0);
  await dialog(page).getByRole("button", { name: "Crear documento" }).dblclick();
  await expect(heading(page, "Informe de alergias")).toBeVisible();
  expect(count(/POST .*document-types$/)).toBe(1);
});

test("one to be signed, from nothing: created, written, seen as the family will and published", async ({ page }) => {
  await open(page, "tipo-nuevo");
  await chip(page, "Se lee y se firma").click();
  await expect(chip(page, "Médico")).toHaveCount(0);
  await chip(page, "Autoriza o no autoriza").click();
  await expect(page.getByText("Una autorización se pide de nuevo cada ronda.")).toBeVisible();
  await page.getByLabel("Nombre").fill("Salidas en bici");
  await page.getByLabel("Explicación para la familia").fill("Inventada.");
  await chip(page, "Crear documento").click();
  await expect(dialog(page)).toContainText("no lo verán hasta que publiques su texto");
  await dialog(page).getByRole("button", { name: "Crear documento" }).click();
  await expect(page.getByText("Las familias no ven este documento hasta que publiques su texto.")).toBeVisible();
  await page.getByRole("link", { name: "Escribir el texto" }).click();
  await publish(page).click();
  await expect(alert(page)).toHaveText("Escribe este texto. Hace falta para publicar.");
  await expect(text(page)).toBeFocused();
  await text(page).fill("Autorizo las salidas.\n\n<b>Con casco</b>");
  await expect(preview(page).locator("[lang=es-ES] p")).toHaveText(["Autorizo las salidas.", "<b>Con casco</b>"]);
  await expect(preview(page).getByRole("button")).toHaveCount(0);
  // Clan has adults: the other two wordings are asked for, going to them.
  await publish(page).click();
  await expect(filter(page, "Quién lo lee")).toContainText("Mayor de edad");
  await write(page, "Autorizo");
  await publish(page).click();
  // The first version has nobody to ask again.
  await expect(dialog(page).getByRole("checkbox")).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Publicar texto" }).click();
  await expect(page.getByRole("heading", { name: "Texto que se firma ahora: versión 1" })).toBeVisible();
});

test("a new version: whether to sign again starts unmarked and says what it means, and the old one stays", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "texto");
  await publish(page).click();
  await expect(alert(page)).toContainText("No has cambiado nada");
  await write(page, "Texto nuevo");
  await publish(page).click();
  const again = dialog(page).getByRole("checkbox", { name: "Pedir que firmen otra vez quienes ya firmaron" });
  await expect(again).not.toBeChecked();
  await expect(dialog(page)).toContainText("Lo que ya han firmado sigue valiendo.");
  await again.click();
  await expect(dialog(page)).toContainText("les volverá a salir como pendiente");
  await expect(dialog(page)).toContainText("Un texto publicado no cambia nunca");
  await expectNoAxeProblems(page);
  await dialog(page).getByRole("button", { name: "Publicar texto" }).dblclick();
  await expect(page.getByRole("heading", { name: "Texto que se firma ahora: versión 3" })).toBeVisible();
  await expect(page.getByText("Se pidió firmar de nuevo a quien ya había firmado.").first()).toBeVisible();
  expect(count(/POST .*versions$/)).toBe(1);
  await page.getByRole("link", { name: "Leer la versión 1" }).click();
  await expect(heading(page, "Versión 1")).toBeVisible();
  await expect(preview(page)).toContainText("aparezca en las fotografías del grupo.");
  await expect(text(page)).toHaveCount(0);
});

test("what is written is not lost by changing the language, leaving the page or a refusal", async ({ page }) => {
  await open(page, "texto");
  await chooseFilter(page, "Idioma", "Catalán");
  await expect(preview(page)).toContainText("En Catalán no hay texto: se lee en Castellano.");
  await text(page).fill("Text inventat");
  await chooseFilter(page, "Idioma", "Castellano");
  await text(page).fill("BORRADOR cambiado");
  await goTo(page, "Derechos de imagen");
  await page.getByRole("link", { name: "Escribir otra versión" }).click();
  await expect(page.getByText("Has recuperado un texto sin publicar.")).toBeVisible();
  await expect(text(page)).toHaveValue("BORRADOR cambiado");
  await chooseFilter(page, "Idioma", "Catalán");
  await expect(text(page)).toHaveValue("Text inventat");
  await text(page).fill("");
  await publish(page).click();
  await dialog(page).getByRole("button", { name: "Publicar texto" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("es un borrador y no se puede publicar");
  await page.keyboard.press("Escape");
  await chooseFilter(page, "Idioma", "Castellano");
  await expect(text(page)).toHaveValue("BORRADOR cambiado");
  await chip(page, "Descartarlo").click();
  await expect(text(page)).toHaveValue(/^BORRADOR · Texto de muestra/);
  await expect(text(page)).toBeFocused();
});

test("before closing or reloading with something unpublished, the browser asks; without it, it does not", async ({ page }) => {
  const asked: string[] = [];
  page.on("dialog", async (one) => {
    asked.push(one.type());
    await one.accept();
  });
  await open(page, "texto");
  await page.reload();
  expect(asked).toEqual([]);
  await expect(preview(page)).toBeVisible();
  await text(page).fill("Sin publicar");
  await page.reload();
  expect(asked).toEqual(["beforeunload"]);
  // Nothing was kept in the browser.
  await expect(text(page)).toHaveValue(/^BORRADOR · Texto de muestra/);
});

/** Somebody else, from another tab of the same browser: the invented server is the same. */
async function meanwhile(page: Page, method: string, path: string, body: object) {
  const status = await page.evaluate(
    async ([m, p, b]) => (await fetch(`/fake/v1/kraal/document-types/${p}`, { method: m, headers: { "Content-Type": "application/json" }, body: b })).status,
    [method, path, JSON.stringify(body)] as const,
  );
  expect(status).toBe(200);
}

test("somebody else published first: it is said, nothing is published over it by accident, and the text stays", async ({ page }) => {
  await open(page, "texto");
  await write(page, "El mío");
  const texts = [{ language: "es-ES", guardian: "El suyo", adult: "El suyo", onBehalf: "El suyo" }];
  await meanwhile(page, "POST", `${TYPES.imageRights}/versions`, { id: "0193f1a0-0000-7000-8000-00000000f001", requiresNewSignature: false, texts });
  await publish(page).click();
  await dialog(page).getByRole("button", { name: "Publicar texto" }).click();
  await expect(dialog(page)).toContainText("ha publicado la versión 3");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Al publicar será la 4")).toBeVisible();
  await expect(text(page)).toHaveValue(/^El mío/);
  await publish(page).click();
  await dialog(page).getByRole("button", { name: "Publicar texto" }).click();
  await expect(page.getByRole("heading", { name: "Texto que se firma ahora: versión 4" })).toBeVisible();
});

test("somebody else archived it while it was being written: it is said, and the text is still there if it is used again", async ({ page }) => {
  await open(page, "texto");
  await write(page, "El mío");
  await meanwhile(page, "PATCH", TYPES.imageRights, { archived: true });
  await publish(page).click();
  await dialog(page).getByRole("button", { name: "Publicar texto" }).click();
  await expect(dialog(page)).toContainText("Este documento está archivado");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await goTo(page, "Derechos de imagen");
  await page.getByRole("button", { name: "Volver a usar" }).click();
  await dialog(page).getByRole("button", { name: "Volver a usar" }).click();
  await page.getByRole("link", { name: "Escribir otra versión" }).click();
  await expect(text(page)).toHaveValue(/^El mío/);
});

test("editing: the kind is seen but not changed, and what was delivered does not change", async ({ page }) => {
  await open(page, "tipo-editar");
  await expect(page.getByText("Lo que las familias ya han entregado o firmado no cambia")).toBeVisible();
  await expect(page.getByText("Esto no se puede cambiar.")).toBeVisible();
  await expect(chip(page, "Se lee y se firma")).toHaveCount(0);
  await chip(page, "Guardar cambios").click();
  await expect(page.getByText("No has cambiado nada.")).toBeVisible();
  await page.getByLabel("Nombre").fill("Tarjeta sanitaria europea");
  await chip(page, "Guardar cambios").click();
  await dialog(page).getByRole("button", { name: "Guardar cambios" }).dblclick();
  await expect(heading(page, "Tarjeta sanitaria europea")).toBeVisible();
});

test("editing at the same time as somebody else: both changes stay", async ({ page }) => {
  await open(page, "tipo-editar");
  await page.getByLabel("Nombre").fill("El nombre mío");
  await meanwhile(page, "PATCH", TYPES.healthCard, { explanation: "La explicación suya", name: "El nombre suyo" });
  await chip(page, "Guardar cambios").click();
  await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog(page)).toContainText("Otra persona del kraal ha cambiado este documento");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByLabel("Nombre")).toHaveValue("El nombre mío");
  await expect(page.getByLabel("Explicación para la familia")).toHaveValue("La explicación suya");
  await chip(page, "Guardar cambios").click();
  await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
  await expect(heading(page, "El nombre mío")).toBeVisible();
  await expect(page.getByText("La explicación suya")).toBeVisible();
});

test("archiving and using it again, only with the keyboard: what was signed is kept, and it is said", async ({ page }) => {
  await open(page, "tipo");
  await page.getByRole("button", { name: "Archivar" }).press("Enter");
  await expect(dialog(page)).toContainText("Lo que ya han entregado o firmado se conserva");
  await dialog(page).getByRole("button", { name: "Archivar" }).press("Enter");
  await expect(page.locator("main").getByRole("status").filter({ hasText: "Documento archivado." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Escribir otra versión" })).toHaveCount(0);
  const restore = page.getByRole("button", { name: "Volver a usar" });
  await expect(restore).toBeFocused();
  await restore.press("Enter");
  await dialog(page).getByRole("button", { name: "Volver a usar" }).press("Enter");
  await expect(page.getByText("El documento vuelve a estar en uso.")).toBeVisible();
});

test("whoever only consults them is offered nothing to change, nor with the address", async ({ page }) => {
  const count = recordRequests(page);
  await simulate(page, { persona: "scouter" });
  await open(page, "tipo");
  await expect(page.getByText("Lo cambian la secretaría y la coordinación de grupo.")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: /Editar|Escribir/ })).toHaveCount(0);
  await expect(page.locator("main").getByRole("button", { name: "Archivar" })).toHaveCount(0);
  for (const path of ["nuevo", `${TYPES.imageRights}/editar`, `${TYPES.imageRights}/texto`]) {
    await page.goto(`/documentos/${path}`);
    await expect(alert(page)).toBeVisible();
    await expect(text(page)).toHaveCount(0);
  }
  expect(count(/(POST|PATCH) .*document-types/)).toBe(0);
});

test("the dialog to publish fits on a phone with the text at 200 %", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "texto");
  await write(page, "Nuevo");
  await enlargeText(page);
  await publish(page).click();
  await expect(dialog(page).getByRole("button", { name: "Publicar texto" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
