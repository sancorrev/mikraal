import { expect, test, type Page } from "@playwright/test";
import { groupBehind, groupsFound } from "../../e2e-support/family";
import { apply, linkOf, newMother, rememberSettings } from "../../e2e-support/group";
import { keptInBrowser, MARTA, NOTHING_KEPT, openAs, PABLO } from "./helpers";

// Package 04: what the coordination changes, the families notice. The group is left as it was.

const TOMAS = "tomas.rivero@example.com";
const BREZO = "Grupo Scout Brezo 214";
const inMain = (page: Page, name: string) => page.locator("main").getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
async function save(page: Page) {
  await inMain(page, "Guardar cambios").click();
  await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Ajustes guardados.")).toBeVisible();
}

test("closing the enrollment, hiding the group and its places: the families notice, and it goes back", async ({ page }) => {
  test.setTimeout(90_000);
  const mother = await newMother();
  const restore = await rememberSettings("Brezo 214");
  try {
    expect((await groupsFound(mother, "Brezo")).map(({ name }) => name)).toContain(BREZO);
    await openAs(page, MARTA, "/ajustes");
    await inMain(page, "Plazo cerrado").click();
    await save(page);
    expect((await groupsFound(mother, "Brezo")).find(({ name }) => name === BREZO)?.enrollmentOpen).toBe(false);
    await expect(apply(mother, "Tarde")).rejects.toThrow(/enrollment-closed/);

    await inMain(page, "Solo con el enlace").click();
    await inMain(page, "Plazo abierto").click();
    await page.getByRole("checkbox", { name: "Poner tope en Ardillas" }).setChecked(true);
    await page.getByLabel("Plazas de Ardillas").fill("0");
    await save(page);
    expect((await groupsFound(mother, "Brezo")).map(({ name }) => name)).not.toContain(BREZO);
    expect(await groupBehind(mother, await linkOf("Brezo 214"))).toMatchObject({ name: BREZO, enrollmentOpen: true });
    await page.reload();
    await expect(page.getByLabel("Plazas de Ardillas")).toHaveValue("0");
    await page.getByRole("checkbox", { name: "Poner tope en Ardillas" }).setChecked(false);
    await save(page);
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Poner tope en Ardillas" })).not.toBeChecked();
  } finally {
    await restore();
  }
});

test("renewing the link: the old one no longer opens the group, and the new one does", async ({ page }) => {
  const mother = await newMother();
  const old = await linkOf("Drago 77");
  expect((await groupBehind(mother, old)).name).toContain("Drago");
  await openAs(page, TOMAS, "/ajustes");
  await expect(page.getByText(old)).toBeVisible();
  await page.getByRole("button", { name: "Renovar" }).click();
  await dialog(page).getByRole("button", { name: "Renovar enlace" }).dblclick();
  await expect(page.getByText("Enlace renovado.")).toBeVisible();
  const renewed = await linkOf("Drago 77");
  await expect(page.getByText(renewed)).toBeVisible();
  expect(renewed).not.toBe(old);
  await expect(groupBehind(mother, old)).rejects.toThrow(/404/);
  expect((await groupBehind(mother, renewed)).name).toContain("Drago");
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("two people at once: the second one is told, and saves over what the first one left", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const restore = await rememberSettings("Drago 77");
  const other = await browser.newPage();
  try {
    await openAs(page, TOMAS, "/ajustes");
    await openAs(other, TOMAS, "/ajustes");
    await inMain(other, "Plazo cerrado").click();
    await save(other);
    await page.getByRole("checkbox", { name: "Poner tope en Clan" }).setChecked(true);
    await page.getByLabel("Plazas de Clan").fill("40");
    await inMain(page, "Guardar cambios").click();
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page).getByText(/ha cambiado los ajustes mientras/)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Seguir" }).click();
    await expect(inMain(page, "Plazo cerrado")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Plazas de Clan")).toHaveValue("40");
    await save(page);
  } finally {
    await restore();
    await other.close();
  }
});

test("the secretary has no settings, not even with the address", async ({ page }) => {
  await openAs(page, PABLO, "/ajustes");
  await expect(page.locator("main")).toContainText("Tu cargo no permite hacer esto");
  await expect(page.getByRole("link", { name: "Ajustes del grupo" })).toHaveCount(0);
});
