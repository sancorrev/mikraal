import { expect, test, type Page } from "@playwright/test";
import { answerRightsRequest, newFamilyOf, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal, PROVIDER, signInAtProvider } from "./helpers";

// Package 14, 43 to 48, against the real backend, file store and provider. What the group answers goes through its API.

const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const PRIVACY = "/familia/privacidad";
const lastRequest = async (family: Family) => (await family.ask<{ requests: { id: string }[] }>("/v1/family/rights-requests")).requests[0]!.id;

test("the copy is prepared and downloaded, and nothing of it stays in the browser", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora" }, { name: "Mario" });
  await enter(page, family);
  await link(page, "Familia").click();
  await link(page, /^Tus datos y privacidad/).click();
  await link(page, /^Llevarte una copia/).click();
  await page.getByRole("radio", { name: "Solo Nora" }).click();
  await button(page, "Preparar la copia").click();
  const ready = button(page, /^Descargar la copia\s*Solo Nora/);
  await expect(ready).toBeVisible({ timeout: 40_000 });
  const saved = page.waitForEvent("download");
  await ready.click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("Copia de mis datos.zip");
  const bytes: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) bytes.push(chunk as Buffer);
  expect(Buffer.concat(bytes).subarray(0, 4).toString("latin1")).toBe("PK\x03\x04");
  await nothingPersonal(page, family);
});

test("a withdrawal is asked for, taken back, asked again and answered", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora" });
  await enter(page, family);
  const ask = async () => {
    await page.goto(`${PRIVACY}/baja`);
    await page.getByRole("radio", { name: /^Darse de baja\s*Nora/ }).click();
    await button(page, "Pedir la baja de Nora").click();
    await expect(title(page, "Petición enviada")).toBeVisible();
    await button(page, "Volver a tus datos").click();
    await link(page, /Has pedido la baja de Nora/).click();
  };
  await ask();
  await button(page, "Retirar la petición").click();
  await expect(page.getByText(/^Se retiró el /)).toBeVisible();
  await ask();
  await answerRightsRequest(await lastRequest(family), { reason: "Hablamos primero." });
  await page.reload();
  await expect(page.getByText("No aceptada")).toBeVisible();
  await expect(page.getByText("Hablamos primero.")).toBeVisible();
  await link(page, "Volver a pedirlo").click();
  await page.getByRole("radio", { name: /borrar los datos/ }).click();
  await button(page, "Pedir la baja y el borrado").click();
  await expect(title(page, "Petición enviada")).toBeVisible();
  const lastDay = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const id = await lastRequest(family);
  await answerRightsRequest(id, { lastDay });
  await page.goto(`${PRIVACY}/peticion/${id}`);
  await expect(title(page, "Baja y borrado de los datos de Nora")).toBeVisible();
  await expect(page.getByText(/^Sus datos empezarán a borrarse el /)).toBeVisible();
  await nothingPersonal(page, family, "Hablamos");
});

test("the account is deleted only after signing in again, and it no longer lets anybody in", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora" });
  await enter(page, family);
  await page.goto(`${PRIVACY}/eliminar`);
  await expect(page.getByText("Nadie más responde por Nora")).toBeVisible();
  await button(page, "Continuar").click();
  // It is asked even though the person has just signed in.
  await expect(page).toHaveURL(PROVIDER);
  await page.locator("input[name=password]").waitFor();
  await signInAtProvider(page, family.email);
  await expect(title(page, "¿Eliminamos tu cuenta?")).toBeVisible();
  await expect(page.getByText(family.email)).toBeVisible();
  await button(page, "Eliminar mi cuenta").click();
  await expect(title(page, "Tu cuenta ya no existe")).toBeVisible();
  await nothingPersonal(page, family);
  await page.goto("/entrar");
  await button(page, "Entrar").click();
  await signInAtProvider(page, family.email);
  await expect(page).toHaveURL(PROVIDER);
  await expect(page.locator("[role=alert]").first()).toBeVisible();
});

test("the legal texts are the server's", async ({ page }) => {
  await page.goto("/privacidad");
  await expect(title(page, "Política de privacidad")).toBeVisible();
  await expect(page.getByText(/^BORRADOR/)).toBeVisible();
});
