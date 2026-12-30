import { expect, test, type Page } from "@playwright/test";
import { documentOf, sign, textSeenBy } from "../../e2e-support/family";
import { archiveType, newFamily, overview, uuidv7 } from "../../e2e-support/group";
import { addressesOf, IRENE, keptInBrowser, MARTA, NOTHING_KEPT, openAs } from "./helpers";

// Packages 05 and 06: what the group asks for and the texts it publishes, with a family on the other side. All made up.

const inMain = (page: Page, name: string) => page.locator("main").getByRole("button", { name, exact: true });
const inDialog = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });

/** Only for the troop, and archived at the end: the seed's families are not left with something else to do. */
async function createSigned(page: Page, name: string) {
  await openAs(page, MARTA, "/documentos/nuevo");
  await inMain(page, "Se lee y se firma").click();
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Explicación para la familia").fill("Documento inventado de una prueba.");
  await page.getByRole("checkbox", { name: "Todas las secciones" }).click();
  await page.getByRole("checkbox", { name: "Tropa" }).click();
  await inMain(page, "Crear documento").click();
  await inDialog(page, "Crear documento").dblclick();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function publish(page: Page, text: string, { asksAgain = false } = {}) {
  await page.getByRole("link", { name: /^Escribir (el texto|otra versión)$/ }).click();
  await page.locator("main").getByRole("textbox").fill(text);
  await inMain(page, "Publicar").click();
  if (asksAgain) await page.getByRole("dialog").getByRole("checkbox").click();
  await inDialog(page, "Publicar texto").dblclick();
}
const isInForce = (page: Page, version: number) =>
  expect(page.getByRole("heading", { name: `Texto que se firma ahora: versión ${version}` })).toBeVisible();

test("a document to sign: hidden without text, signed, and signed again only when it is asked for", async ({ page }) => {
  test.setTimeout(120_000);
  const name = `Normas de prueba ${uuidv7().slice(-6)}`;
  const family = await newFamily("Vera");
  const [vera] = family.children as [(typeof family.children)[0]];
  const status = async () => (await documentOf(family, vera, name)).status;
  try {
    await createSigned(page, name);
    expect((await overview(family, vera)).documents.map(({ type }) => type.name)).not.toContain(name);

    await publish(page, "Primera versión inventada.\n\n<b>Sin negritas</b>");
    await isInForce(page, 1);
    expect(await textSeenBy(family, vera, name)).toMatchObject({ version: 1, text: "Primera versión inventada.\n\n<b>Sin negritas</b>" });
    expect(await status()).toBe("missing");
    await sign(family, vera, name);
    expect(await status()).toBe("up-to-date");

    await publish(page, "Segunda versión, con una errata corregida.");
    await isInForce(page, 2);
    expect(await status()).toBe("up-to-date");

    await publish(page, "Tercera versión, que cambia lo que se firma.", { asksAgain: true });
    await isInForce(page, 3);
    expect(await status()).toBe("missing");
    const record = await page.context().newPage();
    const signed = record.getByRole("region", { name: "Documentación de la ronda" }).getByRole("listitem").filter({ hasText: name });
    await record.goto(`/censo/${vera.id}`);
    await expect(signed).toContainText("Falta");
    await sign(family, vera, name);
    expect(await status()).toBe("up-to-date");
    await record.reload();
    await expect(signed).toContainText(new RegExp(`Firmado.*Madre ${family.surnames}.*Versión 3 del texto`));
    await expect(page.getByRole("link", { name: "Leer la versión 1" })).toBeVisible();
  } finally {
    await archiveType(name);
  }
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("archiving it takes it away from the families, and using it again brings it back with what they signed", async ({ page }) => {
  test.setTimeout(90_000);
  const name = `Archivable ${uuidv7().slice(-6)}`;
  const family = await newFamily("Nadia");
  const [noa] = family.children as [(typeof family.children)[0]];
  const names = async () => (await overview(family, noa)).documents.map(({ type }) => type.name);
  try {
    await createSigned(page, name);
    await publish(page, "Texto inventado.");
    await isInForce(page, 1);
    await sign(family, noa, name);
    await inMain(page, "Archivar").click();
    await inDialog(page, "Archivar").click();
    await expect(page.getByText("Documento archivado.")).toBeVisible();
    expect(await names()).not.toContain(name);
    await inMain(page, "Volver a usar").click();
    await inDialog(page, "Volver a usar").click();
    await expect(page.getByText("El documento vuelve a estar en uso.")).toBeVisible();
    expect((await documentOf(family, noa, name)).status).toBe("up-to-date");
  } finally {
    await archiveType(name);
  }
});

test("whoever coordinates a section consults them, and changes nothing, not even with the address", async ({ page }) => {
  const addresses = addressesOf(page);
  await openAs(page, IRENE, "/documentos");
  await page.getByRole("row", { name: /Derechos de imagen/ }).getByRole("link").click();
  await expect(page.getByRole("heading", { name: /^Texto que se firma ahora/ })).toBeVisible();
  await expect(page.locator("main").getByRole("button", { name: "Archivar" })).toHaveCount(0);
  const type = new URL(page.url()).pathname;
  for (const path of ["/documentos/nuevo", `${type}/editar`, `${type}/texto`]) {
    await page.goto(path);
    await expect(page.locator("main").getByRole("alert")).toBeVisible();
    await expect(page.locator("main").getByRole("textbox")).toHaveCount(0);
  }
  expect(addresses.filter((one) => /imagen/i.test(decodeURIComponent(one)))).toEqual([]);
});
