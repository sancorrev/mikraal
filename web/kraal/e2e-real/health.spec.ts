import { expect, test, type Page } from "@playwright/test";
import { healthSeenBy, oneMedicine, openingsSeenBy, sendHealth } from "../../e2e-support/family";
import { approveHealth, newFamily, newFamilyOf } from "../../e2e-support/group";
import { openAreas } from "../e2e/pickers";
import { addressesOf, IRENE, keptInBrowser, NOTHING_KEPT, openAs, PABLO } from "./helpers";

// Package 07 in the kraal web, against the real backend. Every test brings its own family, and the medicines do not exist.

const opener = (page: Page) => page.getByRole("button", { name: "Abrir el cambio" });
const opened = (page: Page) => expect(page.getByText("Has abierto datos de salud:")).toBeVisible();
const HEALTH = /Zarzamora|pastilla/;

test("a change approved, another adjusted and another rejected: the family sees what was decided and why", async ({ page }) => {
  test.setTimeout(90_000);
  const family = await newFamily("Alba");
  const [alba] = family.children;
  const name = `Alba ${family.surnames}`;
  const heard: string[] = [];
  page.on("console", (message) => heard.push(message.text()));
  const addresses = addressesOf(page);
  const next = async (dose: string) => {
    const id = await sendHealth(family, alba!, oneMedicine("Zarzamora sintética", dose));
    await page.goto(`/solicitudes/salud/${id}`);
    await opener(page).click();
    await opened(page);
  };

  const first = await sendHealth(family, alba!, oneMedicine("Zarzamora sintética", "1 pastilla"));
  await openAs(page, IRENE, "/solicitudes/salud");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL(new RegExp(first));
  expect(await openingsSeenBy(family, alba!)).toHaveLength(0);
  await opener(page).dblclick();
  await opened(page);
  await expect(page.locator("main")).toContainText("Zarzamora sintética");
  expect(await openingsSeenBy(family, alba!)).toMatchObject([{ name: "Irene", position: "section_coordinator" }]);
  await page.getByRole("button", { name: /^Aprobar/ }).click();
  await expect(page.getByText(new RegExp(`^Aprobad.*${name}`))).toBeVisible();
  expect(JSON.stringify((await healthSeenBy(family, alba!)).approved)).toContain("1 pastilla");

  await next("2 pastillas");
  await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Corregir: Medicación" }).click();
  await dialog.getByLabel(/Dosis/).fill("3 pastillas");
  await dialog.getByRole("textbox", { name: /Mensaje/ }).fill("Lo hablamos por teléfono.");
  await dialog.getByRole("button", { name: "Ajustar y aprobar" }).click();
  await expect(page.getByText(/^Aprobada con ajustes/)).toBeVisible();
  let seen = await healthSeenBy(family, alba!);
  expect(seen.lastResolution).toMatchObject({ status: "adjusted", familyMessage: "Lo hablamos por teléfono." });
  expect(JSON.stringify(seen.approved)).toContain("3 pastillas");

  await next("9 pastillas");
  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.getByRole("textbox", { name: "Motivo" }).fill("¿Seguro que son nueve?");
  await page.getByRole("button", { name: "Rechazar cambio" }).click();
  await expect(page.getByText(/^Rechazad[oa]/)).toBeVisible();
  seen = await healthSeenBy(family, alba!);
  expect(seen.lastResolution).toMatchObject({ status: "rejected", familyMessage: "¿Seguro que son nueve?" });
  expect(JSON.stringify(seen.approved)).toContain("3 pastillas");

  expect(await openingsSeenBy(family, alba!)).toHaveLength(3);
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
  expect([...addresses.map(decodeURIComponent), ...heard, await page.title()].filter((one) => HEALTH.test(one))).toEqual([]);
});

test("the record: closed, one opening leaves one entry, and it shows the approved version while a change waits", async ({ page }) => {
  const family = await newFamily("Greta");
  const [greta] = family.children;
  await approveHealth(await sendHealth(family, greta!, oneMedicine("Zarzamora sintética", "1 pastilla")));
  await sendHealth(family, greta!, oneMedicine("Zarzamora sintética", "5 pastillas"));
  const before = (await openingsSeenBy(family, greta!)).length;

  await openAs(page, IRENE, "/censo");
  await page.getByRole("searchbox", { name: "Buscar por nombre" }).fill(`greta ${family.surnames}`);
  await page.getByRole("link", { name: `Abrir Greta ${family.surnames}` }).click();
  const block = page.getByRole("region", { name: "Datos de salud" });
  const open = block.getByRole("button", { name: "Abrir los datos de salud" });
  await expect(open).toBeVisible();
  expect(await openingsSeenBy(family, greta!)).toHaveLength(before);
  await open.dblclick();
  await expect(block).toContainText("1 pastilla");
  await expect(block).not.toContainText("5 pastillas");
  await expect(block).toContainText("Lo que ves aquí es lo último aprobado.");
  const after = await openingsSeenBy(family, greta!);
  expect(after).toHaveLength(before + 1);
  expect(after).toContainEqual(expect.objectContaining({ name: "Irene" }));
});

test("the secretary's does not see the health, not even with the address, and leaves no trace of trying", async ({ page }) => {
  const family = await newFamily("Iria");
  const [iria] = family.children;
  const id = await sendHealth(family, iria!, oneMedicine("Zarzamora sintética", "1 pastilla"));
  await openAs(page, PABLO, `/solicitudes/salud/${id}`);
  await expect(page.getByText("Este cambio ya no espera respuesta, o tu cargo no puede verlo.")).toBeVisible();
  await expect(opener(page)).toHaveCount(0);
  await expect((await openAreas(page)).filter({ hasText: "Cambios de salud" })).toHaveCount(0);
  const addresses = addressesOf(page);
  await page.goto(`/censo/${iria!.id}`);
  const block = page.getByRole("region", { name: "Datos de salud" });
  await expect(block).toContainText("Los ven la coordinación de");
  await expect(block.getByRole("button")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(HEALTH);
  expect(addresses.filter((one) => /\/members\/[^/]+\/health/.test(one))).toEqual([]);
  expect(await openingsSeenBy(family, iria!)).toHaveLength(0);
});

test("whoever coordinates a section does not see another's, not even with the address", async ({ page }) => {
  const family = await newFamilyOf({ name: "Lobezna", birthDate: "2017-04-04" }, { name: "Tropera" });
  const [cub, scout] = family.children;
  const other = await sendHealth(family, cub!, oneMedicine("Zarzamora sintética", "1 pastilla"));
  await sendHealth(family, scout!, oneMedicine("Zarzamora sintética", "1 pastilla"));
  await openAs(page, IRENE, "/solicitudes/salud");
  await expect(page.getByRole("button", { name: new RegExp(`Tropera ${family.surnames}`) })).toBeVisible();
  await expect(page.getByText("Lobezna")).toHaveCount(0);
  await page.goto(`/solicitudes/salud/${other}`);
  await expect(page.getByText("Este cambio ya no espera respuesta, o tu cargo no puede verlo.")).toBeVisible();
  await page.goto(`/censo/${cub!.id}`);
  await expect(page.getByRole("alert").filter({ hasText: "No lo encontramos." })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Lobezna");
  expect(await openingsSeenBy(family, cub!)).toHaveLength(0);
});
