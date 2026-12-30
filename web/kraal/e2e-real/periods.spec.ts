import { expect, test, type Page } from "@playwright/test";
import { confirmPeriod } from "../../e2e-support/family";
import { closePeriod, newFamily } from "../../e2e-support/group";
import { IRENE, MARTA, openAs, PABLO } from "./helpers";

// Package 08: a whole review, from the kraal web, against the real backend. All made up.

const answered = (page: Page, name: string) => page.getByRole("region", { name: /^Han respondido/ }).getByRole("listitem").filter({ hasText: name });
const missing = (page: Page, name: string) => page.getByRole("region", { name: /^Faltan por responder/ }).getByRole("listitem").filter({ hasText: name });

/** The reminders that arrived in the local mailbox for somebody. */
async function remindersTo(email: string) {
  const answer = await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"Recuerda revisar"`)}`);
  return ((await answer.json()) as { messages: { Subject: string }[] }).messages.length;
}

test("a whole review: one family answers without filling in the health, and the other one is reminded", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [quick, slow] = [await newFamily("Rita"), await newFamily("Hugo")];
  const [rita, hugo] = [`Rita ${quick.surnames}`, `Hugo ${slow.surnames}`];

  await openAs(page, MARTA, "/censo");
  await page.getByRole("link", { name: "Pedir que revisen sus datos" }).click();
  await page.getByRole("checkbox", { name: "Todas las secciones" }).click();
  await page.getByRole("checkbox", { name: "Tropa" }).click();
  await page.getByLabel("Último día para responder").fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  await page.getByLabel("Mensaje para las familias").fill("Revisión inventada desde la web.");
  await page.getByRole("button", { name: "Pedir la revisión" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pedir la revisión" }).dblclick();
  await expect(page).toHaveURL(/revisiones\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").at(-1)!;
  try {
    await expect(missing(page, rita)).toBeVisible();
    await confirmPeriod(quick, id);
    await page.reload();
    await expect(answered(page, rita)).toContainText("Sigue igual");
    await expect(answered(page, rita)).toContainText(/Salud\s*Sin rellenar/);
    await expect(missing(page, hugo)).toContainText("Sin recordatorios");

    expect(await remindersTo(slow.email)).toBe(0);
    await page.getByRole("button", { name: /^Recordar a \d+ familias?$/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Enviar recordatorio" }).dblclick();
    await expect(page.getByText(/^Recordatorio enviado/)).toBeVisible();
    await expect(missing(page, hugo)).toContainText("Último recordatorio");
    await expect.poll(() => remindersTo(slow.email), { timeout: 20_000 }).toBe(1);
    // Once a day: until tomorrow there is nobody left to remind.
    await expect(page.getByRole("button", { name: /^Recordar a/ })).toHaveCount(0);

    const secretary = await browser.newPage();
    await openAs(secretary, PABLO, `/censo/revisiones/${id}`);
    await expect(answered(secretary, rita)).toContainText("Sigue igual");
    await expect(answered(secretary, rita)).not.toContainText(/Salud|Sin rellenar/);
    await secretary.close();

    await page.getByRole("button", { name: "Cerrar la revisión" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cerrar la revisión" }).click();
    await expect(page.getByText("Revisión cerrada.")).toBeVisible();
    await expect(answered(page, rita)).toBeVisible();
  } finally {
    await closePeriod(id);
  }
});

test("whoever coordinates a section does not ask for reviews, not even with the address", async ({ page }) => {
  await openAs(page, IRENE, "/censo");
  await expect(page.getByRole("table", { name: "Educandos" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir que revisen sus datos" })).toHaveCount(0);
  await page.goto("/censo/revisiones/nueva");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pedir la revisión" })).toHaveCount(0);
});
