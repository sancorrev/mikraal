import { expect, test, type Page } from "@playwright/test";
import { changeRights, newFamily, resolveDataChange, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal, resetClock } from "./helpers";

// Package 08, 30: asking to change somebody's data against the real backend. The coordination answers through its API. All made up.

interface Changes {
  changeRequests: { id: string; status: string; fields: string[] }[];
  current: { phone?: string; address?: { line: string } };
}
const changes = (family: Family, child = 0) => family.ask<Changes>(`/v1/family/children/${family.children[child]!.id}/data-change-requests`);
const record = (family: Family) => `/familia/${family.children[0]!.id}`;
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

async function newAddress(page: Page, line: string) {
  await press(page, /Domicilio/);
  await page.getByLabel("Calle, número y piso").fill(line);
  await page.getByLabel("Código postal").fill("28802");
  await page.getByLabel("Municipio").fill("Alcalá de Henares");
}
async function send(page: Page) {
  await page.getByRole("button", { name: "Enviar el cambio" }).dblclick();
  await expect(title(page, "Enviado")).toBeVisible();
}

test.beforeAll(() => resetClock());

test("a change approved in part, corrected, and then rejected without altering the record", async ({ page }) => {
  test.setTimeout(90_000);
  const family = await newFamily("Aitana");
  await enter(page, family);
  await page.goto(record(family));
  await page.getByRole("link", { name: "Pedir un cambio" }).click();
  await page.getByLabel("Teléfono").fill("600 000 03");
  await newAddress(page, "Calle Zarzamora 8");
  await press(page, "Usar este domicilio");
  await send(page);
  await nothingPersonal(page, family, "Zarzamora", "600 000 03");
  const [first, ...more] = (await changes(family)).changeRequests;
  expect(more).toEqual([]);
  expect(first).toMatchObject({ status: "submitted", fields: ["address", "phone"] });

  await page.goto("/inicio");
  await page.getByRole("link", { name: /Un cambio de Aitana/ }).click();
  await expect(title(page, "El cambio enviado")).toBeVisible();
  await resolveDataChange(first!.id, [{ field: "address", decision: "approve" }, { field: "phone", decision: "reject", reason: "Falta una cifra." }]);
  await page.reload();
  await expect(title(page, "Aprobado en parte")).toBeVisible();
  await expect(page.locator("section").filter({ hasText: "Teléfono: no aprobado" })).toContainText("«Falta una cifra.»");
  await expect(page.locator("section").filter({ hasText: "Domicilio: aprobado" })).toContainText("Calle Zarzamora 8");
  expect((await changes(family)).current).toMatchObject({ address: { line: "Calle Zarzamora 8" } });

  await page.getByRole("link", { name: "Corregir el teléfono" }).click();
  await expect(page.getByLabel("Teléfono")).toHaveValue("600 000 03");
  await page.getByLabel("Teléfono").fill("600 000 030");
  await send(page);
  const [second] = (await changes(family)).changeRequests;
  await resolveDataChange(second!.id, [{ field: "phone", decision: "reject", reason: "Es el de otra persona." }]);
  await press(page, "Ver la ficha");
  await page.getByRole("link", { name: /Respuesta al último cambio/ }).click();
  await expect(title(page, "No aprobado")).toBeVisible();
  await expect(page.getByText("«Es el de otra persona.»")).toBeVisible();
  expect((await changes(family)).current.phone).toBeUndefined();
});

test("a new address for two children, and each one is answered on its own", async ({ page }) => {
  const family = await newFamily("Bruna", "Ciro");
  await enter(page, family);
  await page.goto(`${record(family)}/datos/cambiar`);
  await newAddress(page, "Calle Nueva 8, 3.º C");
  await expect(page.getByRole("checkbox", { name: /Ciro/ })).toBeChecked();
  await press(page, "Usar este domicilio");
  await expect(page.getByRole("button", { name: /Domicilio nuevo/ })).toContainText("También para Ciro");
  await send(page);
  const [bruna, ciro] = [(await changes(family, 0)).changeRequests[0]!, (await changes(family, 1)).changeRequests[0]!];
  expect(bruna.id).not.toBe(ciro.id);
  await resolveDataChange(ciro.id, [{ field: "address", decision: "approve" }]);
  await page.goto(`/familia/${family.children[1]!.id}`);
  await expect(page.getByText("Calle Nueva 8, 3.º C")).toBeVisible();
  await page.goto(record(family));
  await expect(page.getByText("Domicilio, en revisión.")).toBeVisible();
});

test("who can no longer change them is not left to, not even with the address", async ({ page }) => {
  const family = await newFamily("Dalia");
  await enter(page, family);
  await changeRights(family.children[0]!, ["view", "notices"]);
  await page.goto(record(family));
  await expect(page.getByRole("heading", { name: "Sus datos" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir un cambio" })).toHaveCount(0);
  await page.goto(`${record(family)}/datos/cambiar`);
  await expect(title(page, "No puedes cambiar estos datos")).toBeVisible();
});
