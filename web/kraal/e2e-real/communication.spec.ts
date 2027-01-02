import { expect, test, type Page } from "@playwright/test";
import { boardSeenBy } from "../../e2e-support/family";
import { inDays, newFamily } from "../../e2e-support/group";
import { addressesOf, keptInBrowser, MARTA, NOTHING_KEPT, openAs, PABLO, RAUL, resetClock } from "./helpers";

// Package 11, from the kraal web, against the real backend. All made up.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const press = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name }).click();
const title = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
/** The smallest PNG there is. Real, because the server looks inside. */
const PICTURE = { name: "plano.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==", "base64") };

test.beforeAll(() => resetClock());

test("an announcement with a file: the family has it, sees it corrected, and then it is gone", async ({ page }) => {
  test.setTimeout(120_000);
  const family = await newFamily("Rita");
  const name = `Acampada ${family.surnames}`;
  await openAs(page, MARTA, "/comunicacion/anuncios/nuevo");
  await main(page).getByLabel("Título").fill(name);
  await main(page).getByLabel("Texto").fill("Nos vemos en la plaza.");
  await main(page).getByRole("checkbox", { name: "Tropa" }).click();
  await main(page).getByLabel(/^Día/).fill(inDays(21));
  await main(page).locator("input[type=file]").setInputFiles(PICTURE);
  await expect(main(page)).toContainText("plano");
  await press(page, "Revisar y publicar");
  expect(await boardSeenBy(family)).not.toContain(name);
  await dialog(page).getByRole("button", { name: /^Publicar/ }).dblclick();
  await title(page, name);
  expect(await boardSeenBy(family)).toContain(name);
  await press(page, /^Ver plano/);
  await expect(page.getByRole("img", { name: /^Imagen de plano/ })).toBeVisible();
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);

  await main(page).getByRole("link", { name: "Editar" }).click();
  await main(page).getByLabel("Lugar (opcional)").fill("Plaza Mayor");
  await press(page, "Guardar cambios");
  await title(page, name);
  await expect(main(page)).toContainText("Plaza Mayor");
  await press(page, "Retirar del tablón");
  await dialog(page).getByRole("button", { name: "Retirar del tablón" }).click();
  await expect(page.getByText("Anuncio retirado. Las familias ya no lo ven.")).toBeVisible();
  expect(await boardSeenBy(family)).not.toContain(name);
});

test("a scouter sends a notice to the section, and the family has it", async ({ page }) => {
  test.setTimeout(90_000);
  const family = await newFamily("Hugo");
  const text = `Aviso inventado de ${family.surnames}`;
  const asked = addressesOf(page);
  await openAs(page, RAUL, "/comunicacion/avisos/nuevo");
  await main(page).getByLabel("Aviso").fill(text);
  await press(page, /^Enviar a \d+ familias$/);
  await dialog(page).getByRole("button", { name: "Enviar aviso" }).dblclick();
  await title(page, "Aviso de Tropa");
  await expect(main(page)).toContainText(text);
  expect(await boardSeenBy(family)).toContain(text);
  expect(asked.filter((address) => decodeURIComponent(address).includes("inventado"))).toEqual([]);
});

test("the mailbox of the group: not without permission, and connected and disconnected with the local provider", async ({ page }) => {
  await openAs(page, MARTA, "/ajustes/correo?error=access_denied&state=made-up");
  await expect(main(page)).toContainText("No se ha conectado el correo");
  await expect(page).toHaveURL(/\/ajustes\/correo$/);
  await main(page).getByRole("link", { name: "Volver a los ajustes" }).click();
  await press(page, "Conectar con el correo de pruebas");
  await expect(main(page)).toContainText("Correo conectado");
  // What it came back with goes from the address, and is not kept.
  await expect(page).toHaveURL(/\/ajustes\/correo$/);
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
  await main(page).getByRole("link", { name: "Volver a los ajustes" }).click();
  await press(page, "Desconectar");
  await dialog(page).getByRole("button", { name: "Desconectar" }).click();
  await expect(main(page).getByRole("button", { name: "Conectar con el correo de pruebas" })).toBeVisible();
});

test("whoever does not write to the families does not find how", async ({ page }) => {
  await openAs(page, PABLO, "/comunicacion/avisos");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nuevo aviso" })).toHaveCount(0);
});
