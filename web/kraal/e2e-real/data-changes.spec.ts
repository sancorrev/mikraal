import { expect, test } from "@playwright/test";
import { askDataChange, dataChangesSeenBy } from "../../e2e-support/family";
import { newFamily, resolveDataChange } from "../../e2e-support/group";
import { MARTA, openAs, PABLO } from "./helpers";

// Package 08 in the kraal web, against the real backend. Every test brings its own family.

const ADDRESS = { line: "Calle Inventada 7", postalCode: "28012", municipality: "Madrid" };

test("the address is approved and the phone is not: the family gets the reason, and the record has the address", async ({ page }) => {
  const family = await newFamily("Olmo");
  const [olmo] = family.children;
  const name = `Olmo ${family.surnames}`;
  await askDataChange(family, olmo!, { address: ADDRESS, phone: "600 000 321" });

  await openAs(page, PABLO, "/solicitudes/datos");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.getByRole("row", { name: /^Domicilio/ })).toContainText("Calle Inventada 7");
  await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /Teléfono/ }).click();
  await dialog.getByRole("textbox", { name: "Motivo para no aprobar Teléfono" }).fill("Ese número no existe.");
  await dialog.getByRole("button", { name: "Ajustar y aprobar" }).dblclick();
  await expect(page.getByText(`Aprobada una parte del cambio de datos de ${name}.`)).toBeVisible();
  expect(await dataChangesSeenBy(family, olmo!)).toContain("Ese número no existe.");

  await page.goto(`/censo/${olmo!.id}`);
  const data = page.getByRole("region", { name: "Datos", exact: true });
  await expect(data).toContainText("Calle Inventada 7");
  await expect(data).not.toContainText("600 000 321");
});

test("if somebody else answers first, it is said who and what, and what was written stays", async ({ page }) => {
  const family = await newFamily("Saúl");
  const id = await askDataChange(family, family.children[0]!, { phone: "600 000 322" });
  await openAs(page, PABLO, `/solicitudes/datos/${id}`);
  await page.getByRole("button", { name: "Rechazar" }).click();
  const reason = page.getByRole("textbox", { name: "Motivo" });
  await reason.fill("Falta un número.");
  await resolveDataChange(id, [{ field: "phone", decision: "approve" }]);
  await page.getByRole("button", { name: "Rechazar cambio" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Marta");
  await expect(reason).toHaveValue("Falta un número.");
  await page.getByRole("dialog").getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Saúl ${family.surnames}`) })).toHaveCount(0);
});

test("the group's coordination answers them too", async ({ page }) => {
  const family = await newFamily("Zoe");
  const id = await askDataChange(family, family.children[0]!, { phone: "600 000 323" });
  await openAs(page, MARTA, `/solicitudes/datos/${id}`);
  await page.getByRole("button", { name: "Aprobar cambio" }).click();
  await expect(page.getByText(`Aprobado el cambio de datos de Zoe ${family.surnames}.`)).toBeVisible();
  expect(await dataChangesSeenBy(family, family.children[0]!)).toContain('"approved"');
});
