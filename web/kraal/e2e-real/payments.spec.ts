import { expect, test, type Page } from "@playwright/test";
import { paymentCalled, sendProof, toPaySeenBy } from "../../e2e-support/family";
import { askForPayment, newFamilyOf } from "../../e2e-support/group";
import { keptInBrowser, NOTHING_KEPT, openAs, PABLO, PROVIDER, codeAtProvider, passwordAtProvider } from "./helpers";

// Package 13, from the kraal web and against the real backend. Elena is the treasurer of the seed.

const ELENA = "elena.soto@example.com";
const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: true });
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).dblclick();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const mark = () => Math.random().toString(36).slice(2, 8);

test("a payment, from asking for it to its receipt and to stopping another", async ({ page }) => {
  test.setTimeout(120_000);
  const family = await newFamilyOf({ name: "Nora" });
  const nora = `Nora ${family.surnames}`;
  const what = `Saco ${mark()}`;
  await openAs(page, ELENA, "/pagos");
  await page.getByRole("button", { name: "Pedir un pago" }).click();
  const member = dialog(page).getByLabel("Educando", { exact: true });
  await member.selectOption(family.children[0]!.id);
  await dialog(page).getByLabel("Concepto", { exact: true }).fill(what);
  await dialog(page).getByLabel("Importe, en euros").fill("20,50");
  await dialog(page).getByLabel("Fecha límite").fill(inDays(20));
  await confirm(page, "Pedir el pago");
  await expect(page.getByText(`Pago pedido a la familia de ${nora}. Ya lo tiene en la app.`)).toBeVisible();
  await expect.poll(() => toPaySeenBy(family)).toEqual([[what, 2050]]);

  await page.getByRole("searchbox").fill(what);
  await expect(page.getByRole("row")).toHaveCount(2);
  const payment = await paymentCalled(family, what);
  await sendProof(family, payment);
  await page.reload();
  await page.getByRole("searchbox").fill(what);
  await expect(row(page, nora)).toContainText("Por revisar");
  await row(page, nora).getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: `${nora}: ${what}` })).toBeVisible();
  await expect(page.getByRole("img", { name: `Justificante de ${nora}` })).toBeVisible();
  await button(page, "Pedir otro justificante").click();
  await dialog(page).getByRole("textbox").fill("No se ve la fecha.");
  await confirm(page, "Pedir otro");
  await expect(page.getByText(`Pedido otro justificante. La familia de ${nora} ya lo tiene en la app.`)).toBeVisible();

  await sendProof(family, payment);
  await page.goto(`/pagos/justificantes/${payment}`);
  await button(page, "Marcar pagado").dblclick();
  await expect(page.getByText(new RegExp(`^Pagado\\. El recibo \\d{4}.\\d+ ya está en la app de la familia de ${nora}\\.$`))).toBeVisible();
  await page.goto(`/pagos/${payment}`);
  await expect(main(page)).toContainText(/El kraal lo marcó pagado.*El kraal pidió otro justificante/s);
  const saved = page.waitForEvent("download");
  await button(page, "Descargar el recibo").click();
  expect((await saved).suggestedFilename()).toMatch(/^Recibo .*\.pdf$/);

  const other = await askForPayment(family.children[0]!.id, `Fular ${mark()}`, 900);
  await page.goto(`/pagos/${other.id}`);
  await button(page, "Dejar de pedirlo").click();
  await confirm(page, "Dejar de pedirlo");
  await expect(page.getByText("Pago anulado. La familia ya no lo ve.")).toBeVisible();
  expect(await toPaySeenBy(family)).toEqual([]);
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("a fee for a section, the plan of whoever joins later, and closing it", async ({ page }) => {
  test.setTimeout(150_000);
  const early = await newFamilyOf({ name: "Vera" });
  let late = early;
  const what = `Seguro ${mark()}`;
  await openAs(page, ELENA, "/pagos/cuotas/nueva");
  await main(page).getByLabel("Concepto", { exact: true }).fill(what);
  await main(page).getByLabel("Importe total, en euros").fill("10");
  // Only the troop: whatever is left asked for in the seed goes away when it is closed.
  await main(page).getByRole("checkbox", { name: "Todas las secciones" }).click();
  await main(page).getByRole("checkbox", { name: "Tropa" }).click();
  await main(page).getByRole("checkbox", { name: /descuento por hermanos/ }).click();
  await main(page).getByLabel("Fecha límite").fill(inDays(20));
  await button(page, "Añadir un plazo").click();
  await button(page, "Añadir un plazo").click();
  await main(page).getByLabel("Plazo 2, hasta").fill(inDays(50));
  await main(page).getByLabel("Plazo 3, hasta").fill(inDays(80));
  await expect(main(page)).toContainText(/Cada educando10\s€.*3,34\s€.*3,33\s€.*3,33\s€/);
  await button(page, /^Crear y pedir a \d+ educandos?$/).dblclick();
  await expect(page.getByRole("heading", { level: 1, name: what })).toBeVisible();
  const fee = page.url();
  try {
    // Vera has just come in, so it goes into the plan that is still to be confirmed. Teo comes later and gets it too.
    const planOf = async (member: string) => {
      await page.goto("/pagos/planes");
      await main(page).getByRole("button", { name: new RegExp(member) }).click({ timeout: 2_000 });
      await expect(page.getByRole("heading", { name: `Lo que pagará ${member}` })).toBeVisible();
    };
    await planOf(`Vera ${early.surnames}`);
    await expect(row(page, `${what}, 1 de 3`)).toContainText(/3,34\s€/);
    expect(await toPaySeenBy(early)).toEqual([]);

    late = await newFamilyOf({ name: "Teo" });
    const teo = `Teo ${late.surnames}`;
    await expect(() => planOf(teo)).toPass({ timeout: 20_000 });
    expect(await toPaySeenBy(late)).toEqual([]);
    await button(page, "Ajustar").click();
    await dialog(page).getByRole("group", { name: `${what}, 1 de 3` }).getByLabel("Se pide, en euros").fill("0");
    await dialog(page).getByLabel("Motivo, solo para el kraal").fill("Beca");
    await confirm(page, "Guardar los cambios");
    await expect(page.getByText("Plan ajustado. Falta confirmarlo.")).toBeVisible();
    await button(page, "Confirmar el plan").dblclick();
    await expect(page.getByText(`Plan confirmado. La familia de ${teo} ya ve sus pagos.`)).toBeVisible();
    const asked = async () => (await toPaySeenBy(late)).filter(([title]) => title === what);
    await expect.poll(asked).toEqual([[what, 333], [what, 333]]);
  } finally {
    await page.goto(fee);
    await button(page, "Cerrar la cuota").click();
    await dialog(page).getByRole("checkbox").click();
    await confirm(page, "Cerrar la cuota");
    await expect(page.getByText("Cuota cerrada. Lo que faltaba por pagar está anulado.")).toBeVisible();
  }
  expect((await toPaySeenBy(late)).map(([title]) => title)).not.toContain(what);
});

test("the account only changes after signing in again, and the same one is left", async ({ page }) => {
  await openAs(page, ELENA, "/pagos/cuenta");
  const iban = (await main(page).getByText(/^ES\d\d /).textContent())!;
  await button(page, "Cambiar la cuenta").click();
  await dialog(page).getByRole("button", { name: "Entrar otra vez" }).click();
  await expect(page).toHaveURL(PROVIDER);
  await passwordAtProvider(page, ELENA);
  await codeAtProvider(page);
  await expect(page).toHaveURL(/\/pagos\/cuenta\/cambiar$/);
  await dialog(page).getByLabel("IBAN", { exact: true }).fill(iban);
  await confirm(page, "Cambiar la cuenta");
  await expect(page.getByText("Cuenta guardada. Hemos avisado a la coordinación.")).toBeVisible();
  await expect(main(page)).toContainText(iban);
});

test("the secretary has nothing to do with the money", async ({ page }) => {
  await openAs(page, PABLO, "/pagos");
  await expect(main(page).getByRole("alert")).toContainText("Tu cargo no permite hacer esto.");
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Pagos" })).toHaveCount(0);
});
