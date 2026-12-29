import { expect, test, type Page } from "@playwright/test";
import { applicationsSeenBy, deliver, documentOf, documentSeenBy } from "../../e2e-support/family";
import { apply, approveRequest, newFamily, newMother } from "../../e2e-support/group";
import { IRENE, keptInBrowser, MARTA, NOTHING_KEPT, openAs } from "./helpers";

// Packages 04 and 05 in the kraal web, against the real backend. Every test brings its own family.

const HEALTH_CARD = "Tarjeta sanitaria";

/** All the addresses the browser asks for or shows. */
function addressesOf(page: Page) {
  const seen: string[] = [];
  page.on("request", (request) => seen.push(request.url()));
  page.on("framenavigated", (frame) => seen.push(frame.url()));
  return seen;
}

test("a document is rejected with a reason, sent again and approved, and the family sees it", async ({ page }) => {
  const family = await newFamily("Vera");
  const [vera] = family.children;
  const name = `Vera ${family.surnames}`;
  await deliver(family, vera!, HEALTH_CARD, "2030-05-31");
  const addresses = addressesOf(page);

  await openAs(page, IRENE, "/solicitudes/documentos");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name: `${HEALTH_CARD} de ${name}` })).toBeVisible();
  await expect(page.getByRole("row", { name: /Fecha de caducidad/ })).toContainText("31 may 2030");
  // Nothing is opened until somebody asks for it, and then only once.
  const opened = () => addresses.filter((address) => /\/v1\/(kraal\/files|files\/content)/.test(address)).length;
  expect(opened()).toBe(0);
  await page.getByRole("button", { name: "Ver pagina-1.png" }).click();
  const picture = page.getByRole("img", { name: "Imagen de pagina-1.png" });
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(opened()).toBe(2);

  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.getByRole("textbox", { name: "Motivo" }).fill("La foto está movida. ¿Nos la envías otra vez?");
  await page.getByRole("button", { name: "Rechazar documento" }).click();
  await expect(page.getByText(`Rechazado: ${HEALTH_CARD} de ${name}.`)).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(name) })).toHaveCount(0);
  expect(await documentSeenBy(family, vera!, HEALTH_CARD)).toContain("La foto está movida. ¿Nos la envías otra vez?");
  expect((await documentOf(family, vera!, HEALTH_CARD)).status).toBe("missing");

  await deliver(family, vera!, HEALTH_CARD, "2031-05-31");
  await page.goto("/solicitudes/documentos");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.getByRole("button", { name: "Aprobar documento" }).dblclick();
  await expect(page.getByText(`Aprobado: ${HEALTH_CARD} de ${name}.`)).toBeVisible();
  expect((await documentOf(family, vera!, HEALTH_CARD)).status).toBe("up-to-date");

  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
  for (const address of addresses.filter((one) => one.startsWith("http://localhost:3001"))) {
    expect(decodeURIComponent(address)).not.toMatch(/Vera|Prueba|irene|movida/i);
  }
  expect(await page.title()).not.toMatch(/Vera|Prueba/);
});

test("adjusting the date approves it, and what the family sees is the corrected one", async ({ page }) => {
  const family = await newFamily("Leo");
  const [leo] = family.children;
  await deliver(family, leo!, HEALTH_CARD, "2030-05-31");
  await openAs(page, IRENE, "/solicitudes/documentos");
  await page.getByRole("button", { name: new RegExp(`Leo ${family.surnames}`) }).click();
  await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Fecha de caducidad").fill("2029-05-31");
  await dialog.getByLabel("Mensaje para la familia").fill("Pone 2029.");
  await dialog.getByRole("button", { name: "Ajustar y aprobar" }).click();
  await expect(page.getByText(/^Aprobado con ajustes/)).toBeVisible();
  const seen = await documentSeenBy(family, leo!, HEALTH_CARD);
  expect(seen).toContain("2029-05-31");
  expect(seen).toContain("Pone 2029.");
});

test("if a colleague resolves it first, it is said and what was written stays", async ({ page }) => {
  const family = await newFamily("Nil");
  const id = await deliver(family, family.children[0]!, HEALTH_CARD, "2030-05-31");
  await openAs(page, MARTA, `/solicitudes/documentos/${id}`);
  await page.getByRole("button", { name: "Rechazar" }).click();
  const reason = page.getByRole("textbox", { name: "Motivo" });
  await reason.fill("Falta la otra cara.");
  await approveRequest(id);
  await page.getByRole("button", { name: "Rechazar documento" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Otra persona del kraal ya lo ha aprobado");
  await expect(reason).toHaveValue("Falta la otra cara.");
  await page.getByRole("dialog").getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: new RegExp(`Nil ${family.surnames}`) })).toHaveCount(0);
  expect((await documentOf(family, family.children[0]!, HEALTH_CARD)).status).toBe("up-to-date");
});

test("an application is admitted, and the family has the place", async ({ page }) => {
  const mother = await newMother();
  const id = await apply(mother, "Alma");
  await openAs(page, MARTA, `/solicitudes/inscripciones/${id}`);
  await expect(page.getByRole("heading", { name: `Alma ${mother.surnames}` })).toBeVisible();
  await expect(page.getByText(`Abuela ${mother.surnames}`)).toBeVisible();
  await page.getByRole("button", { name: "Admitir" }).click();
  const dialog = page.getByRole("dialog", { name: "Admitir a Alma" });
  // The seed's troop may or may not have filled up with other runs.
  const over = dialog.getByRole("checkbox", { name: "Admitir por encima del tope" });
  if (await over.isVisible()) await over.click();
  for (const right of await dialog.getByRole("group", { name: /Madre/ }).getByRole("checkbox").all()) await expect(right).toBeChecked();
  await dialog.getByRole("button", { name: "Admitir" }).click();
  await expect(page.getByText(`Admitida la solicitud de Alma ${mother.surnames}.`)).toBeVisible();
  expect(await applicationsSeenBy(mother, id)).toContain('"admitted"');
});

test("an application is rejected with an internal note, and the family never receives it", async ({ page }) => {
  const mother = await newMother();
  const id = await apply(mother, "Gael");
  await openAs(page, MARTA, `/solicitudes/inscripciones/${id}`);
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("group", { name: "Lo lee la familia" }).getByRole("textbox").fill("Este año no quedan plazas.");
  await dialog.getByRole("group", { name: "Solo lo ve el kraal" }).getByRole("textbox").fill("Hablarlo en el consejo de octubre.");
  await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
  await expect(page.getByText(`Rechazada la solicitud de Gael ${mother.surnames}.`)).toBeVisible();
  const seen = await applicationsSeenBy(mother, id);
  expect(seen).toContain("Este año no quedan plazas.");
  expect(seen).not.toMatch(/consejo|internalNote/);

  // The kraal does keep it, apart from the message.
  await page.goto(`/solicitudes/inscripciones/${id}`);
  await expect(page.getByRole("group", { name: "Solo lo ve el kraal" })).toContainText("Hablarlo en el consejo de octubre.");
  await expect(page.getByRole("group", { name: "Lo lee la familia" })).not.toContainText("consejo");
});

test("whoever only coordinates a section does not see the others, not even with the address", async ({ page }) => {
  const mother = await newMother();
  await apply(mother, "Tropera", "2014-04-04");
  const cub = await apply(mother, "Lobata", "2017-04-04");
  await openAs(page, IRENE, "/solicitudes/inscripciones");
  await expect(page.getByRole("button", { name: new RegExp(`Tropera ${mother.surnames}`) })).toBeVisible();
  await expect(page.getByText("Lobata")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Manada" })).toHaveCount(0);
  await page.goto(`/solicitudes/inscripciones/${cub}`);
  await expect(page.getByRole("alert").filter({ hasText: "No lo encontramos." })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Lobata");

  // From the waiting list it can be admitted later.
  await page.goto("/solicitudes/inscripciones");
  await page.getByRole("button", { name: new RegExp(`Tropera ${mother.surnames}`) }).click();
  await page.getByRole("button", { name: "Poner en lista de espera" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Poner en lista de espera" }).click();
  await expect(page.getByText(/está en lista de espera\.$/)).toBeVisible();
  await page.getByRole("link", { name: /^Lista de espera/ }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Tropera ${mother.surnames}`) })).toBeVisible();
});
