import { expect, test, type Page } from "@playwright/test";
import { askForPayment, newFamilyOf, publishOuting } from "../../e2e-support/group";
import { enter, nothingPersonal } from "./helpers";

// Package 13, 39 to 42, against the real backend and file store. What the treasury does goes through its API.

const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const mark = () => Math.random().toString(36).slice(2, 8);
const PDF = { name: "nómina de Nora.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF") };

test("a payment, from the home to its receipt", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora" });
  const what = `Saco ${mark()}`;
  const payment = await askForPayment(family.children[0]!.id, what, 2050);
  await enter(page, family);
  await link(page, /^Pagar 20,50/).click();
  await expect(title(page, what)).toBeVisible();
  const { reference } = await family.ask<{ reference: string }>(`/v1/family/payments/${payment.id}`);
  await expect(page.getByText(reference)).toBeVisible();
  // The account is new to them, but nobody changed it on them.
  await expect(page.getByText("Grupo Scout Brezo 214")).toBeVisible();

  const send = async (first: string) => {
    await link(page, first).click();
    await page.getByTestId("files").setInputFiles(PDF);
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Justificante enviado")).toBeVisible();
    await button(page, "Ver mis pagos").click();
  };
  await send("Ya la he hecho");
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
  await payment.askForAnotherProof("No se ve la fecha.");
  await page.reload();
  await link(page, new RegExp(what)).click();
  await expect(page.getByText("«No se ve la fecha.»")).toBeVisible();
  await send("Enviar otro justificante");
  await payment.verify();
  await page.reload();
  await link(page, new RegExp(what)).click();
  const saved = page.waitForEvent("download");
  await button(page, /^Recibo /).click();
  expect((await saved).suggestedFilename()).toMatch(/^Recibo \d{4}-\d+\.pdf$/);
  await nothingPersonal(page, family, what, reference, "ES91", "nómina");
});

test("an activity with a price is paid from what was signed", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: "2014-04-04" });
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name, { places: 10, priceCents: 600 });
  try {
    await enter(page, family);
    await page.goto(`/calendario/${outing.id}/inscribir`);
    await button(page, "Firmar por Nora").click();
    // The payment comes by an event, a moment later.
    await expect(page.getByText(/^Quedan 6\s€ por pagar\. Tienes hasta el/)).toBeVisible({ timeout: 15_000 });
    await button(page, "Pagar ahora").click();
    await link(page, new RegExp(name)).click();
    await expect(link(page, "Ya la he hecho")).toBeVisible();
    await page.goto(`/calendario/${outing.id}`);
    await expect(link(page, /^Pagar 6/)).toBeVisible();
  } finally {
    await outing.cancel();
  }
  // Cancelled, nothing is owed for it.
  await expect.poll(async () => (await family.ask<{ toPay: unknown[] }>("/v1/family/payments")).toPay).toEqual([]);
});
