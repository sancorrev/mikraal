import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { expectNoAxeProblems, open, recordRequests, simulate, watchForLeaks } from "./helpers";

// Package 04 on the kraal's web: how the group is found, its places and its link. All invented.

const dialog = (page: Page) => page.getByRole("dialog");
const inMain = (page: Page, name: string | RegExp) => page.locator("main").getByRole("button", { name, exact: true });
const save = async (page: Page) => {
  await inMain(page, "Guardar cambios").click();
  await dialog(page).getByRole("button", { name: "Guardar cambios" }).dblclick();
};
const LINK = /https:\/\/familias\.example\.com\/enlaces\/codigo-inventado-\d+/;

test("says what is going to change before saving, and saves it once", async ({ page }) => {
  const asked = recordRequests(page);
  await open(page, "ajustes");
  await inMain(page, "Guardar cambios").click();
  await expect(page.getByText("No has cambiado nada.")).toBeVisible();

  await inMain(page, "Solo con el enlace").click();
  await inMain(page, "Plazo cerrado").click();
  const preview = page.getByRole("region", { name: "Así ven el grupo las familias" });
  await expect(preview).toContainText(/solo quien abra su enlace.*Plazo cerrado/);
  await page.getByRole("checkbox", { name: "Poner tope en Tropa" }).click();
  await page.getByRole("checkbox", { name: "Poner tope en Clan" }).click();
  await page.getByLabel("Plazas de Clan").fill("0");
  await expect(page.getByText("Cero plazas:")).toBeVisible();

  await inMain(page, "Guardar cambios").click();
  for (const text of ["dejará de salir en el buscador", "Se cerrará el plazo", "Tropa: sin tope. Antes, 24 plazas.", "Clan: 0 plazas. Antes, sin tope."]) {
    await expect(dialog(page)).toContainText(text);
  }
  await expectNoAxeProblems(page);
  await dialog(page).getByRole("button", { name: "Guardar cambios" }).dblclick();
  await expect(page.getByText("Ajustes guardados.")).toBeVisible();
  expect(asked(/PUT .*settings/)).toBe(1);

  await page.reload();
  await expect(inMain(page, "Plazo cerrado")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("checkbox", { name: "Poner tope en Tropa" })).not.toBeChecked();
  await expect(page.getByLabel("Plazas de Clan")).toHaveValue("0");
});

test("places that are not a number are not sent, and it goes there", async ({ page }) => {
  await open(page, "ajustes");
  const field = page.getByLabel("Plazas de Manada");
  await field.fill("muchas".slice(0, 3));
  await inMain(page, "Guardar cambios").click();
  await expect(field).toBeFocused();
  await expect(page.getByText("Escribe un número de 0 a 500, o quita el tope.")).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
});

test("a colleague saved first: it is said, nothing of theirs is lost and neither is what was being changed", async ({ page }) => {
  await simulate(page, { scenario: "overtaken" });
  const asked = recordRequests(page);
  await open(page, "ajustes");
  await page.getByLabel("Plazas de Tropa").fill("26");
  await save(page);
  await expect(dialog(page).getByText(/Alguien del kraal ha cambiado los ajustes/)).toBeVisible();
  expect(asked(/PUT/)).toBe(0);
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(inMain(page, "Plazo cerrado")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Plazas de Tropa")).toHaveValue("26");
  await save(page);
  await expect(page.getByText("Ajustes guardados.")).toBeVisible();
});

test("copies the link, downloads its QR and renews both, saying what stops working", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const elsewhere: string[] = [];
  page.on("request", (request) => new URL(request.url()).hostname !== "localhost" && !request.url().startsWith("blob:") && elsewhere.push(request.url()));
  const asked = recordRequests(page);
  await open(page, "ajustes");
  const before = await page.getByText(LINK).textContent();
  await page.getByRole("button", { name: "Copiar enlace" }).click();
  await expect(page.getByText("Enlace copiado.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(before);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar QR" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("qr-del-grupo.png");
  expect((await readFile(await file.path())).subarray(1, 4).toString()).toBe("PNG");

  await page.getByRole("button", { name: "Renovar" }).click();
  await expect(dialog(page)).toContainText("los carteles con su QR dejarán de valer al momento");
  await expectNoAxeProblems(page);
  await dialog(page).getByRole("button", { name: "Renovar enlace" }).dblclick();
  await expect(page.getByText("Enlace renovado.")).toBeVisible();
  await expect(page.getByText("Enlace copiado.")).toHaveCount(0);
  expect(await page.getByText(LINK).textContent()).not.toBe(before);
  expect(asked(/POST .*settings\/link/)).toBe(1);
  expect(elsewhere).toEqual([]);
});

test("if a colleague has just renewed it, it is not renewed again", async ({ page }) => {
  await simulate(page, { scenario: "overtaken" });
  const asked = recordRequests(page);
  await open(page, "ajustes");
  await page.getByRole("button", { name: "Renovar" }).click();
  await dialog(page).getByRole("button", { name: "Renovar enlace" }).click();
  await expect(dialog(page).getByText(/Alguien del kraal acaba de renovarlo/)).toBeVisible();
  expect(asked(/POST .*settings\/link/)).toBe(0);
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText(/codigo-inventado-2/)).toBeVisible();
});

test("a group that has not been checked is told what it cannot do and why, and is not offered it", async ({ page }) => {
  await simulate(page, { scenario: "unverified-group" });
  await open(page, "ajustes");
  await expect(page.getByText(/mikraal aún no ha verificado este grupo/)).toBeVisible();
  await expect(inMain(page, "Plazo abierto")).toHaveCount(0);
  await expect(page.getByText("Todavía no la ve nadie: falta la verificación.")).toBeVisible();
  await expectNoAxeProblems(page);
  await expect(page).toHaveScreenshot("ajustes-sin-verificar.png", { fullPage: true });
});

test("only whoever coordinates the group has them, not even with the address", async ({ page }) => {
  await simulate(page, { persona: "secretary" });
  const asked = recordRequests(page);
  await page.goto("/ajustes");
  await expect(page.locator("main")).toContainText("Tu cargo no permite hacer esto");
  await expect(page.getByRole("link", { name: "Ajustes del grupo" })).toHaveCount(0);
  expect(asked(/settings/)).toBe(0);
});

test("the link is nowhere in the browser but on the screen", async ({ page }) => {
  const leaks = watchForLeaks(page, /codigo-inventado|enlaces\//);
  await open(page, "ajustes");
  await page.getByRole("button", { name: "Copiar enlace" }).click();
  await page.getByRole("button", { name: "Renovar" }).click();
  await dialog(page).getByRole("button", { name: "Renovar enlace" }).click();
  await expect(page.getByText("Enlace renovado.")).toBeVisible();
  expect(await leaks()).toEqual([]);
});
