import { expect, test, type Page } from "@playwright/test";
import { adjustHealth, approveHealth, changeRights, newFamily, openHealth, rejectHealth, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal, resetClock } from "./helpers";

// Package 07: the health record against the real backend. The troop's coordination answers through its API. All made up.

interface Health {
  approved?: { content: Record<string, { answer?: string; items?: Record<string, unknown>[]; details?: string }> };
  pendingChange?: { id: string; submitted: Record<string, unknown> };
}
const health = (family: Family) => family.ask<Health>(`/v1/family/children/${family.children[0]!.id}/health`);
const place = (family: Family) => `/familia/${family.children[0]!.id}/salud`;
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const answer = (page: Page, question: string | RegExp, value: "Sí" | "No") => page.getByRole("radiogroup", { name: question }).getByRole("radio", { name: value }).click();
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

/** The first time. Whatever the group asks on its own, and the contacts, are left without an answer. */
async function fillIn(page: Page, family: Family) {
  await page.goto(place(family));
  await page.getByRole("link", { name: "Rellenar la ficha" }).click();
  await answer(page, /alergias/, "No");
  await press(page, "Seguir");
  await answer(page, /medicación/, "Sí");
  await page.getByLabel("Nombre").fill("Zarzamora sintética");
  await page.getByLabel(/Dosis/).fill("1 pastilla");
  await answer(page, "¿La lleva encima?", "Sí");
  await press(page, "Seguir");
  // How many are left depends on what the group asks.
  const step = (n: number) => page.getByLabel(new RegExp(`^Paso ${n} de `));
  const total = Number((await step(3).getAttribute("aria-label"))!.split(" ").at(-1));
  for (let n = 3; n < total; n++) {
    await expect(step(n)).toBeVisible();
    await press(page, "Dejar sin contestar");
  }
  await expect(title(page, "Esto es lo que envías")).toBeVisible();
  await press(page, "Firmar y enviar");
  await expect(title(page, "Enviado")).toBeVisible();
}

async function changeDose(page: Page, family: Family, dose: string) {
  await page.goto(place(family));
  await page.getByRole("link", { name: "Enviar un cambio" }).click();
  await page.getByRole("checkbox", { name: /Medicación/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByLabel(/Dosis/).fill(dose);
  await press(page, "Seguir");
  await page.getByRole("button", { name: "Firmar y enviar" }).dblclick();
  await expect(title(page, "Enviado")).toBeVisible();
}

test.beforeAll(() => resetClock());

test("a record filled in, approved, and changed: adjusted with a message, and rejected without altering it", async ({ page }) => {
  test.setTimeout(120_000);
  const heard: string[] = [];
  page.on("console", (m) => heard.push(m.text()));
  const family = await newFamily("Aitana");
  await enter(page, family);
  await fillIn(page, family);
  await nothingPersonal(page, family, "Zarzamora", "1 pastilla");

  const sent = (await health(family)).pendingChange!;
  expect(sent.submitted).toMatchObject({ allergies: { answer: "no" }, diet: { answer: "unanswered" }, conditions: { answer: "unanswered" } });
  await press(page, "Ver la ficha");
  await expect(page.getByText("Aún no hay nada aprobado.", { exact: false })).toBeVisible();
  // Who opens it is told to the family.
  await openHealth(sent.id);
  await approveHealth(sent.id);
  await page.goto(`${place(family)}/quien-la-ve`);
  await expect(page.getByRole("listitem").filter({ hasText: "Irene" }).first()).toContainText("Coordinación de sección");
  await page.goto(place(family));
  await expect(page.getByText(/^Última revisión:/)).toBeVisible();
  await expect(page.getByText("Zarzamora sintética")).toBeVisible();

  await changeDose(page, family, "2 pastillas");
  const second = (await health(family)).pendingChange as { id: string; submitted: { medication: { answer: string; items: object[] } } };
  const { medication } = second.submitted;
  await adjustHealth(second.id, { ...second.submitted, medication: { ...medication, items: medication.items.map((i) => ({ ...i, dose: "Media pastilla" })) } }, "Lo hablamos por teléfono.");
  await page.goto(place(family));
  const card = page.locator("section").filter({ hasText: "El grupo ha cambiado" });
  await expect(card).toContainText("2 pastillas");
  await expect(card).toContainText("Media pastilla");
  await expect(card).toContainText("«Lo hablamos por teléfono.»");

  await changeDose(page, family, "9 pastillas");
  await rejectHealth((await health(family)).pendingChange!.id, "¿Puedes confirmar la dosis?");
  await page.goto(place(family));
  await expect(page.getByText("«¿Puedes confirmar la dosis?»")).toBeVisible();
  await expect(page.getByText("Media pastilla")).toBeVisible();
  await expect(page.getByText("9 pastillas")).toHaveCount(0);
  expect((await health(family)).approved!.content.medication!.items![0]!.dose).toBe("Media pastilla");
  await nothingPersonal(page, family, "Zarzamora", "pastilla");
  expect(heard.join("\n")).not.toMatch(/zarzamora|pastilla/i);
});

test("who cannot see it does not receive it, not even with the address", async ({ page }) => {
  const family = await newFamily("Vera");
  await enter(page, family);
  await fillIn(page, family);
  await approveHealth((await health(family)).pendingChange!.id);
  await page.goto(place(family));
  await expect(page.getByText("Zarzamora sintética")).toBeVisible();

  await changeRights(family.children[0]!, ["notices"]);
  // With the screen open, the first time it asks again.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(title(page, "No puedes ver esta ficha")).toBeVisible();
  await expect(page.getByText("Zarzamora sintética")).toHaveCount(0);
  const asked: string[] = [];
  page.on("request", (r) => r.url().endsWith("/health") && asked.push(r.url()));
  for (const at of ["", "/cambio", "/rellenar", "/quien-la-ve"]) {
    await page.goto(place(family) + at);
    await expect(title(page, "No puedes ver esta ficha")).toBeVisible();
  }
  expect(asked).toEqual([]);
  const answered = await page.request.get(`/v1/family/children/${family.children[0]!.id}/health`, { headers: { "Mikraal-App": "0.1.0" } });
  expect(answered.status()).toBe(403);
  expect(await answered.text()).not.toMatch(/zarzamora/i);
});
