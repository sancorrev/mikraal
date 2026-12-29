import { expect, test, type Page } from "@playwright/test";
import { newFamily, openPeriod, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal, resetClock } from "./helpers";

// Package 08, 31: a review the group asks for, answered against the real backend. All made up.

interface Periods {
  updatePeriods: { id: string; members: { member: { name: string }; healthOpened: boolean; confirmation?: { blocks: Record<string, string>; confirmedBy: { isMe: boolean } } }[] }[];
}
const members = async (family: Family, id: string) => (await family.ask<Periods>("/v1/family/update-periods")).updatePeriods.find((p) => p.id === id)!.members;
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const answer = (page: Page, card: string | RegExp, value: string) => page.getByRole("radiogroup", { name: card }).getByRole("radio", { name: value }).click();

test.beforeAll(() => resetClock());

test("a whole review for two children: one phone changes, and the rest is the same", async ({ page }) => {
  test.setTimeout(90_000);
  const family = await newFamily("Elia", "Fidel");
  const period = await openPeriod("Revisión inventada");
  try {
    await enter(page, family);
    await page.locator("a[href^='/revisar/']").first().click();
    // Another one open at the same time does not matter: this is the one answered.
    await page.goto(`/revisar/${period.id}`);
    await expect(page.getByText("«Revisión inventada»")).toBeVisible();
    await answer(page, "Datos", "Cambiar");
    await press(page, "Elia");
    await page.getByLabel("Teléfono").fill("600 000 009");
    await press(page, "Enviar el cambio");
    await press(page, "Volver a la revisión");
    await answer(page, "Datos", "Sigue igual");
    await answer(page, /Quién cuida/, "Sigue igual");
    await answer(page, "Documentos", "Visto");
    expect((await members(family, period.id)).map((m) => m.healthOpened)).toEqual([false, false]);
    for (const name of ["Elia", "Fidel"]) {
      await page.getByRole("link", { name: `Salud de ${name}` }).click();
      // Nobody has filled it in yet, and that does not hold the answer back.
      await press(page, "Dejarla sin rellenar");
      await expect(title(page, "¿Sigue todo igual?")).toBeVisible();
      await expect(page.getByRole("link", { name: `Salud de ${name}` })).toContainText("Sin rellenar");
    }
    await page.getByRole("link", { name: "Seguir" }).click();
    await page.getByRole("button", { name: "Enviar respuesta" }).dblclick();
    await expect(title(page, "Ya has respondido")).toBeVisible();
    // The server says it on its own: nobody has filled them in.
    const same = { guardians: "unchanged", documents: "unchanged", health: "not-filled" };
    expect((await members(family, period.id)).map((m) => [m.member.name, m.confirmation?.confirmedBy.isMe, m.confirmation?.blocks])).toEqual([
      ["Elia", true, { data: "changed", ...same }],
      ["Fidel", true, { data: "unchanged", ...same }],
    ]);
    await nothingPersonal(page, family, "600 000 009");
  } finally {
    await period.close();
  }
  await page.reload();
  await expect(title(page, "Esta revisión ya no está abierta")).toBeVisible();
});
