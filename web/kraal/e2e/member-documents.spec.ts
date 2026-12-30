import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, recordRequests, simulate, startChoosing, stopChoosing, TYPES, watchForLeaks } from "./helpers";

// Packages 05 and 06, from the roster: what is pending, asking for a document and what each family signed.

const rows = (page: Page) => page.getByRole("table", { name: "Educandos" }).locator("tbody").getByRole("row");
const dialog = (page: Page) => page.getByRole("dialog");
async function select(page: Page, name: string) {
  await startChoosing(page);
  await page.getByRole("checkbox", { name: new RegExp(name) }).click();
}
const askButton = (page: Page) => page.getByRole("group", { name: "Acciones para la selección" }).getByRole("button", { name: "Pedir documento" });
const block = (page: Page) => page.getByRole("region", { name: "Documentación de la ronda" });
const document = (page: Page, name: string) => block(page).getByRole("listitem").filter({ hasText: name });

async function record(page: Page, name: string) {
  await stopChoosing(page);
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(block(page)).toBeVisible();
}

test("the pending ones, by themselves, without leaving it in the address", async ({ page }) => {
  await open(page, "educandos");
  await page.getByRole("button", { name: /^Documentación pendiente/ }).click();
  await expect(rows(page)).toHaveText([/Lucía Herrero.*Falta 1/, /Iker Prieto.*Faltan 2/, /Leo Castillo.*Falta 1/, /Vega Montes.*Faltan 2/]);
  await expect(page).toHaveURL(/\/censo$/);
});

test("asking several families: to how many, before sending it; once; and they have it as pending", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  for (const name of ["Lucía", "Sofía", "Vega"]) await select(page, name);
  await askButton(page).click();
  await dialog(page).getByLabel("Documento").selectOption("Documento de identidad (falta a 3)");
  await expect(dialog(page)).toContainText("Llegará a 3 familias, por 3 educandos.");
  await expect(dialog(page)).toContainText("En 1 familia aún no hay nadie con cuenta");
  await expectNoAxeProblems(page);
  expect(count(/POST .*document-requests$/)).toBe(0);
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).dblclick();
  await expect(page.getByText("Documento pedido.")).toBeVisible();
  expect(count(/POST .*document-requests$/)).toBe(1);
  await expect(rows(page).filter({ hasText: "Sofía" })).toContainText("Falta 1");
  await expect(askButton(page)).toHaveCount(0);
  await record(page, "Sofía Navarro Gil");
  await expect(document(page, "Documento de identidad")).toContainText(/Pedido por el grupo.*Falta/);
});

test("whoever has it already is not asked again: it is said before sending, and nothing is sent to them", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/document-requests")) sent.push(request.postData() ?? "");
  });
  await open(page, "educandos");
  // Lucía's health card is under review, and so is Iker's identity document: each one needs what the other has.
  for (const name of ["Lucía", "Iker"]) await select(page, name);
  await askButton(page).click();
  const type = dialog(page).getByLabel("Documento");
  await expect(type.locator("option")).toHaveText([
    "Derechos de imagen (falta a 1)",
    "Documento de identidad (falta a 1)",
    "Tarjeta sanitaria (falta a 1)",
  ]);
  await expect(dialog(page)).toContainText("Lucía Herrero ya lo ha firmado: no se le pide.");
  await type.selectOption("Documento de identidad (falta a 1)");
  await expect(dialog(page)).toContainText("Iker Prieto ya lo ha entregado: no se le pide.");
  await type.selectOption("Tarjeta sanitaria (falta a 1)");
  await expect(dialog(page)).toContainText("Llegará a 1 familia, por 1 educando.");
  await expect(dialog(page)).toContainText("Lucía Herrero ya lo ha entregado: no se le pide.");
  await expectNoAxeProblems(page);
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).click();
  await expect(page.getByText("Documento pedido.")).toBeVisible();
  expect(sent.map((body) => JSON.parse(body).memberIds)).toEqual([["0193f1a0-0000-7000-8000-0000000d0061"]]);
});

test("if they have just delivered it, nobody is asked and it is said", async ({ page }) => {
  await open(page, "educandos");
  await select(page, "Iker");
  await askButton(page).click();
  await page.route("**/document-requests", (route) => {
    const { id, documentTypeId, memberIds } = route.request().postDataJSON();
    return route.fulfill({ json: { id, documentTypeId, memberIds: [], settledMemberIds: memberIds, requestedAt: "2026-11-01T10:00:00Z" } });
  });
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).click();
  await expect(dialog(page)).toContainText("No se ha pedido a nadie: acaban de entregarlo.");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Documento pedido.")).toHaveCount(0);
});

test("only what can be asked of all of them: if there is nothing, it says why and sends nothing", async ({ page }) => {
  const count = recordRequests(page);
  await simulate(page, { persona: "secretary" });
  await open(page, "educandos");
  await select(page, "Lucía");
  await askButton(page).click();
  await expect(dialog(page).getByLabel("Documento").locator("option")).toHaveText(["Derechos de imagen (ya firmado)", "Documento de identidad"]);
  await expect(dialog(page).getByLabel("Documento")).toHaveValue(TYPES.identity);
  await expect(dialog(page).getByRole("option", { name: /ya firmado/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(askButton(page)).toBeFocused();
  expect(count(/POST .*document-requests$/)).toBe(0);
});

test("if one of them can no longer be asked, nobody is, and it is said", async ({ page }) => {
  await open(page, "educandos");
  await select(page, "Lucía");
  await askButton(page).click();
  await simulate(page, { scenario: "overtaken" });
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).click();
  await expect(dialog(page)).toContainText("No se ha pedido a nadie");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText("Documento pedido.")).toHaveCount(0);
});

test("somebody archived the document meanwhile: nobody is asked, and it is said", async ({ page }) => {
  await open(page, "educandos");
  await select(page, "Iker");
  await askButton(page).click();
  await dialog(page).getByLabel("Documento").selectOption("Derechos de imagen");
  await page.evaluate(
    (id) => fetch(`/fake/v1/kraal/document-types/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: '{"archived":true}' }),
    TYPES.imageRights,
  );
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).click();
  await expect(dialog(page)).toContainText("acaba de archivar ese documento");
});

test("whoever reviews nothing is not offered to select or to ask", async ({ page }) => {
  await simulate(page, { persona: "scouter" });
  await open(page, "educandos");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("a «No» to the photos is read in the list and first thing in the record, also by a scouter", async ({ page }) => {
  await open(page, "educandos");
  await expect(rows(page).filter({ hasText: "Noa Ferrer" })).toContainText("No autoriza: Derechos de imagen");
  await expect(page.locator("main").getByText(/^No autoriza/)).toHaveCount(1);
  await record(page, "Noa Ferrer Sanz");
  await expect(page.getByText("No autoriza: Derechos de imagen")).toBeVisible();
  await expect(document(page, "Derechos de imagen")).toContainText("No autoriza");
});

test("the record: how each document is, who signed, as what and which text; nothing that signs, and no health opened", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await expect(block(page)).toContainText("1 de 2 al día.");
  await expect(document(page, "Tarjeta sanitaria")).toContainText(/En revisión.*Caduca el 20 nov 2026/);
  await expect(document(page, "Documento de identidad")).toContainText(/Opcional.*Sin entregar/);
  await expect(document(page, "Derechos de imagen")).toContainText(/Autoriza.*Lo firmó Ana Campos, como tutor o tutora, el 3 oct 2026, 18:20\. Versión 2 del texto\./);
  await expect(block(page).getByRole("button")).toHaveText(["Descargar copia de Derechos de imagen"]);
  await expect(block(page).getByRole("checkbox")).toHaveCount(0);
  await document(page, "Tarjeta sanitaria").getByRole("link", { name: "Revisar lo que ha enviado" }).click();
  await expect(page.getByRole("heading", { level: 2, name: /Lucía Herrero/ })).toBeVisible();
  expect(count(/\/health|\/files|\/copy/)).toBe(0);
});

test("an adult signs for herself", async ({ page }) => {
  await open(page, "educandos");
  await record(page, "Sofía Navarro Gil");
  await expect(document(page, "Derechos de imagen")).toContainText("Lo firmó Sofía Navarro Gil, en su propio nombre");
});

test("whoever does not review what is medical sees how it is, and nothing else", async ({ page }) => {
  await simulate(page, { persona: "secretary" });
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await expect(document(page, "Tarjeta sanitaria")).toContainText("En revisión");
  await expect(document(page, "Tarjeta sanitaria")).not.toContainText("Caduca");
  await expect(document(page, "Tarjeta sanitaria").getByRole("link")).toHaveCount(0);
});

test("the copy is only asked for when it is pressed, once, and stays nowhere", async ({ page }) => {
  const leaks = watchForLeaks(page, /Ana|Campos|Lucía|Herrero|Derechos de imagen/);
  const count = recordRequests(page);
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  expect(count(/\/copy$/)).toBe(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar copia de Derechos de imagen" }).dblclick();
  const file = await download;
  expect(file.suggestedFilename()).toBe("copia-firmada.pdf");
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe("%PDF-");
  expect(count(/\/copy$/)).toBe(1);
  expect(await leaks()).toEqual([]);
});

test("if the copy fails it is said, and it is not asked for again by itself", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "educandos");
  await record(page, "Lucía Herrero");
  await page.route("**/copy", (route) => route.fulfill({ status: 503, contentType: "application/problem+json", body: '{"status":503,"code":"unavailable"}' }));
  await page.getByRole("button", { name: /^Descargar copia/ }).click();
  await expect(document(page, "Derechos de imagen").getByRole("alert")).toBeVisible();
  expect(count(/\/copy$/)).toBe(1);
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, width] of [["escritorio", 1440], ["1200", 1200], ["360", 360]] as const) {
    test(`asking and a «No» · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 900 });
      await open(page, "educandos");
      for (const name of ["Lucía", "Vega"]) await select(page, name);
      await askButton(page).click();
      await expect(dialog(page)).toContainText("Lucía Herrero ya lo ha firmado: no se le pide.");
      await expectNoAxeProblems(page);
      await expect(page).toHaveScreenshot(`pedir-documento-${size}-${theme}.png`);
      await page.keyboard.press("Escape");
      await expectNoAxeProblems(page);
      await record(page, "Noa Ferrer Sanz");
      await expectNoAxeProblems(page);
      await expectNoSidewaysScroll(page);
      await expect(page).toHaveScreenshot(`ficha-no-autoriza-${size}-${theme}.png`, { fullPage: true });
    });
  }
}

test("asking and the record fit on a phone with the text at 200 %", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "educandos");
  await enlargeText(page);
  await select(page, "Lucía");
  await askButton(page).click();
  await expect(dialog(page).getByRole("button", { name: "Pedir a las familias" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.keyboard.press("Escape");
  await record(page, "Noa Ferrer Sanz");
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("ficha-no-autoriza-360-letra-200.png", { fullPage: true });
});
