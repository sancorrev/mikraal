import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { documentOf, openingsSeenBy, sign } from "../../e2e-support/family";
import { archiveType, newFamily, overview, uuidv7 } from "../../e2e-support/group";
import { IRENE, keptInBrowser, MARTA, NOTHING_KEPT, openAs, PABLO } from "./helpers";

// Packages 05 and 06, from the roster and the record, with families on the other side. All made up.

const IMAGE = "Derechos de imagen";
const inMain = (page: Page, name: string) => page.locator("main").getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("table", { name: "Educandos" }).getByRole("row").filter({ hasText: name });
const document = (page: Page, name: string) =>
  page.getByRole("region", { name: "Documentación de la ronda" }).getByRole("listitem").filter({ hasText: name });

test("a «No» to the photos is seen at once, by a section's coordination too, and the «Yes» that comes after", async ({ page }) => {
  test.setTimeout(90_000);
  const family = await newFamily("Olmo");
  const [olmo] = family.children as [(typeof family.children)[0]];
  const name = `Olmo ${family.surnames}`;
  await openAs(page, IRENE, `/censo/${olmo.id}`);
  await expect(document(page, IMAGE)).toContainText("Falta");

  await sign(family, olmo, IMAGE, "no");
  await page.reload();
  await expect(page.getByText(`No autoriza: ${IMAGE}`)).toBeVisible();
  await expect(document(page, IMAGE)).toContainText(new RegExp(`No autoriza.*Lo firmó Madre ${family.surnames}, como tutor o tutora, el .* Versión \\d+ del texto`));
  await page.goto("/censo");
  await expect(row(page, name)).toContainText(`No autoriza: ${IMAGE}`);

  await sign(family, olmo, IMAGE, "yes");
  await page.reload();
  await expect(row(page, name)).toBeVisible();
  await expect(row(page, name)).not.toContainText("No autoriza");
  await row(page, name).getByRole("link").click();
  await expect(document(page, IMAGE)).toContainText("Autoriza");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: `Descargar copia de ${IMAGE}` }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("copia-firmada.pdf");
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe("%PDF-");
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
  // Nothing of this opens anybody's health.
  expect(await openingsSeenBy(family, olmo)).toEqual([]);
});

test("a new document, optional, is asked of two families and not of a third one, and archived", async ({ page }) => {
  test.setTimeout(120_000);
  const name = `Justificante ${uuidv7().slice(-6)}`;
  const families = [await newFamily("Bruna"), await newFamily("Ciro"), await newFamily("Dalia")] as const;
  const seen = async (family: (typeof families)[number]) => (await overview(family, family.children[0]!)).documents.find(({ type }) => type.name === name);
  try {
    await openAs(page, MARTA, "/documentos/nuevo");
    await page.getByLabel("Nombre").fill(name);
    await page.getByLabel("Explicación para la familia").fill("Documento inventado de una prueba.");
    await page.getByRole("checkbox", { name: "Es obligatorio" }).click();
    // Not for the troop: it is only asked of whoever is named.
    await page.getByRole("checkbox", { name: "Todas las secciones" }).click();
    await page.getByRole("checkbox", { name: "Clan" }).click();
    await inMain(page, "Crear documento").click();
    await dialog(page).getByRole("button", { name: "Crear documento" }).dblclick();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    expect(await seen(families[0])).toBeUndefined();

    await page.getByRole("link", { name: "Censo" }).click();
    for (const { surnames } of families.slice(0, 2)) await page.getByRole("checkbox", { name: new RegExp(surnames) }).click();
    await page.getByRole("button", { name: "Pedir documento" }).click();
    await dialog(page).getByLabel("Documento").selectOption(`${name} (falta a 2)`);
    await expect(dialog(page)).toContainText("Llegará a 2 familias, por 2 educandos.");
    await dialog(page).getByRole("button", { name: "Pedir a las familias" }).dblclick();
    await expect(page.getByText("Documento pedido.")).toBeVisible();
    expect((await documentOf(families[0], families[0].children[0]!, name)).status).toBe("missing");
    expect(await seen(families[1])).toBeDefined();
    expect(await seen(families[2])).toBeUndefined();
    await row(page, families[0].surnames).getByRole("link").click();
    await expect(document(page, name)).toContainText(/Pedido por el grupo.*Falta/);

    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Documentos" }).click();
    await page.getByRole("link", { name: `Abrir ${name}` }).click();
    await inMain(page, "Archivar").click();
    await dialog(page).getByRole("button", { name: "Archivar" }).click();
    await expect(page.getByText("Documento archivado.")).toBeVisible();
    expect(await seen(families[0])).toBeUndefined();
  } finally {
    await archiveType(name);
  }
});

test("with several chosen, whoever has it already is not asked again", async ({ page }) => {
  test.setTimeout(120_000);
  const [signed, missing] = [await newFamily("Aliso"), await newFamily("Sauce")];
  await sign(signed, signed.children[0]!, IMAGE, "yes");
  await openAs(page, MARTA, "/censo");
  for (const { surnames } of [signed, missing]) await page.getByRole("checkbox", { name: new RegExp(surnames) }).click();
  await page.getByRole("button", { name: "Pedir documento" }).click();
  await dialog(page).getByLabel("Documento").selectOption(`${IMAGE} (falta a 1)`);
  await expect(dialog(page)).toContainText("Llegará a 1 familia, por 1 educando.");
  await expect(dialog(page)).toContainText(`Aliso ${signed.surnames} ya lo ha firmado: no se le pide.`);
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).click();
  await expect(page.getByText("Documento pedido.")).toBeVisible();
  expect((await documentOf(missing, missing.children[0]!, IMAGE)).requested).toBe(true);
  expect((await documentOf(signed, signed.children[0]!, IMAGE)).requested).toBe(false);
});

test("each one is only offered what they review: the secretary, nothing medical; a section's coordination, only that", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const { surnames } = await newFamily("Elio");
  const offered = async (tab: Page) => {
    await tab.getByRole("checkbox", { name: new RegExp(surnames) }).click();
    await tab.getByRole("button", { name: "Pedir documento" }).click();
    await expect(dialog(tab).getByText(/^Llegará a 1 familia/)).toBeVisible();
    return (await dialog(tab).textContent()) ?? "";
  };
  await openAs(page, PABLO, "/censo");
  expect(await offered(page)).not.toContain("Tarjeta sanitaria");
  const other = await browser.newPage();
  await openAs(other, IRENE, "/censo");
  const irene = await offered(other);
  expect(irene).toContain("Tarjeta sanitaria");
  expect(irene).not.toContain(IMAGE);
  await other.close();
});
