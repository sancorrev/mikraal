import { expect, test, type Page } from "@playwright/test";
import { orderFor, partsCalled, sendProof, signUpFor, toPaySeenBy } from "../../e2e-support/family";
import { inDays, newFamilyOf, publishOuting } from "../../e2e-support/group";
import { keptInBrowser, NOTHING_KEPT, openAs } from "./helpers";

// Packages 15 and 17, from the kraal web and against the real backend. Elena is the treasurer of the seed.

const ELENA = "elena.soto@example.com";
const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: true });
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).dblclick();
const mark = () => Math.random().toString(36).slice(2, 8);

test("an order form, from opening it to handing over what was ordered", async ({ page }) => {
  test.setTimeout(120_000);
  const family = await newFamilyOf({ name: "Nora" });
  const nora = `Nora ${family.surnames}`;
  const what = `Uniforme ${mark()}`;
  await openAs(page, ELENA, "/pagos/pedidos/nuevo");
  await main(page).getByLabel("Título").fill(what);
  await main(page).getByLabel("Se puede pedir hasta").fill(inDays(10));
  await main(page).getByLabel("Se paga hasta").fill(inDays(20));
  await main(page).getByLabel("Artículo", { exact: true }).fill("Pañoleta");
  await main(page).getByLabel("Precio, en euros").fill("6");
  await button(page, "Abrir el pedido").dblclick();
  await expect(page.getByRole("heading", { level: 1, name: what })).toBeVisible();
  const form = page.url();
  try {
    await orderFor(family, family.children[0]!, form.split("/").at(-1)!, 2);
    expect(await toPaySeenBy(family)).toEqual([[what, 1200]]);
    await page.reload();
    await expect(row(page, nora)).toContainText(/2 Pañoleta.*12\s€.*Por pagar/);
    await row(page, nora).getByRole("link").click();
    await button(page, "Marcar como pagado").click();
    await confirm(page, "Marcar 12 € como pagados");
    await expect.poll(() => toPaySeenBy(family)).toEqual([]);
    await page.goto(form);
    await page.getByRole("checkbox", { name: `Seleccionar a ${nora}` }).click();
    await button(page, "Marcar como entregado").click();
    await expect(row(page, nora)).toContainText("Entregado");
  } finally {
    await page.goto(form);
    await button(page, "Cerrar el pedido").click();
    await confirm(page, "Cerrar el pedido");
    await expect(page.getByText(/^Pedido cerrado/)).toBeVisible();
  }
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("one transfer that pays two parts is answered once", async ({ page }) => {
  test.setTimeout(120_000);
  const family = await newFamilyOf({ name: "Nora", birthDate: "2014-04-04" });
  const nora = `Nora ${family.surnames}`;
  const what = `Ruta ${mark()}`;
  const outing = await publishOuting(what, { places: 10, priceCents: 900, instalments: [{ dueDate: inDays(10), amountCents: 400 }, { dueDate: inDays(18), amountCents: 500 }] });
  try {
    await signUpFor(family, family.children[0]!, outing.id);
    // The payments come by an event, a moment later.
    await expect.poll(async () => (await partsCalled(family, what)).length, { timeout: 15_000 }).toBe(2);
    const [first, second] = await partsCalled(family, what);
    await sendProof(family, first!, [second!]);
    await openAs(page, ELENA, `/pagos/justificantes/${first}`);
    await expect(main(page)).toContainText(new RegExp(`${nora}: ${what}, 2 plazos`));
    await expect(main(page)).toContainText(/9\s€/);
    await button(page, "Marcar pagados los 2").dblclick();
    await expect(page.getByText(/^Pagado\. El recibo/)).toBeVisible();
    await expect.poll(() => toPaySeenBy(family)).toEqual([]);
    await page.goto(`/pagos/${second}`);
    await expect(main(page)).toContainText(/Pagado el/);
  } finally {
    await outing.cancel();
  }
});

test("an expense is written down and voided, and the result goes with it", async ({ page }) => {
  const what = `Autobús ${mark()}`;
  await openAs(page, ELENA, "/pagos/ingresos-y-gastos");
  await page.getByRole("button", { name: "Apuntar gasto o ingreso" }).click();
  await dialog(page).getByLabel("Concepto", { exact: true }).fill(what);
  await dialog(page).getByLabel("Importe, en euros").fill("96");
  await dialog(page).getByRole("button", { name: /^Apuntar/ }).dblclick();
  const line = main(page).getByRole("listitem").filter({ hasText: what });
  await expect(line).toHaveCount(1);
  await expect(line).toContainText(/96\s€/);
  await line.getByRole("button", { name: /^Anular/ }).click();
  await dialog(page).getByRole("textbox").fill("Era una prueba");
  await dialog(page).getByRole("button", { name: /^Anular/ }).dblclick();
  await expect(line).toContainText("Anulado: Era una prueba");
});
