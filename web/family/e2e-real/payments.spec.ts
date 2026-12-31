import { expect, test, type Page } from "@playwright/test";
import { askForPayment, inDays, letFamiliesOrder, newFamilyOf, publishOuting } from "../../e2e-support/group";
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

test("the two parts of an activity in one transfer", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: "2014-04-04" });
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name, { places: 10, priceCents: 900, instalments: [{ dueDate: inDays(10), amountCents: 400 }, { dueDate: inDays(18), amountCents: 500 }] });
  try {
    await enter(page, family);
    await page.goto(`/calendario/${outing.id}`);
    await expect(page.getByText(/^9\s€ por persona, de una vez o en 2 plazos$/)).toBeVisible();
    await page.goto(`/calendario/${outing.id}/inscribir`);
    await button(page, "Firmar por Nora").click();
    await expect(page.getByText(/^Quedan 9\s€ por pagar, de una vez o a plazos/)).toBeVisible({ timeout: 15_000 });
    await button(page, "Pagar ahora").click();
    // Only the part that comes next.
    await link(page, new RegExp(`${name}.*plazo 1 de 2`)).click();
    await page.getByRole("radio", { name: /^Todo de una vez/ }).click();
    await link(page, "Ya la he hecho").click();
    await page.getByTestId("files").setInputFiles(PDF);
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Justificante enviado")).toBeVisible();
    await expect(page.getByText("Nora, los 2 plazos")).toBeVisible();
    expect((await family.ask<{ toPay: unknown[]; inReview: { together?: unknown }[] }>("/v1/family/payments"))).toMatchObject({
      toPay: [], inReview: [{ together: { amountCents: 900, payments: 2 } }, { together: { amountCents: 900, payments: 2 } }],
    });
    await button(page, "Ver mis pagos").click();
    await expect(link(page, new RegExp(name))).toHaveCount(1);
  } finally {
    await outing.cancel();
  }
});

test("an order, its payment, and changing one's mind", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora" });
  const what = `Uniforme ${mark()}`;
  const form = await letFamiliesOrder(what);
  try {
    await enter(page, family);
    await page.goto("/pagos");
    await link(page, new RegExp(what)).click();
    await link(page, /^N?\s*Pedir para Nora/).click();
    await button(page, "Añadir uno: Polar").click();
    await page.getByRole("radio", { name: "M", exact: true }).click();
    await button(page, "Añadir uno: Pañoleta").click();
    await button(page, "Hacer el pedido").click();
    await expect(title(page, "Pedido hecho")).toBeVisible();
    // The payment is there at once.
    await button(page, "Pagar ahora").click();
    await expect(title(page, what)).toBeVisible();
    await expect(page.getByText(/^31\s€$/).first()).toBeVisible();
    await link(page, "Ver el pedido").click();
    await link(page, "Cambiar o cancelar el pedido de Nora").click();
    await button(page, "Quitar uno: Pañoleta").click();
    await button(page, "Guardar los cambios").click();
    await expect(title(page, "Pedido cambiado")).toBeVisible();
    expect((await family.ask<{ toPayCents: number }>("/v1/family/payments")).toPayCents).toBe(2500);
    await button(page, "Ver el pedido").click();
    await link(page, "Cambiar o cancelar el pedido de Nora").click();
    await button(page, "Cancelar el pedido").click();
    await button(page, "Cancelar el pedido").click();
    await expect(link(page, /Pedir para Nora/)).toBeVisible();
    expect((await family.ask<{ toPay: unknown[] }>("/v1/family/payments")).toPay).toEqual([]);
    await nothingPersonal(page, family, what, "Polar");
  } finally {
    await form.close();
  }
});
