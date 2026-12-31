import { expect, test, type Page } from "@playwright/test";
import type { OrderForm } from "../lib/orders/types";
import { recordRequests } from "./account-helpers";
import { problemsWith } from "./contract";
import { call, formAt, inside, MARIO, NORA, noViolations, ORDER_FORM, ORDER_PAYMENT, orderMeanwhile, treasuryDoes, writtenDown } from "./inside-helpers";

// 49 to 51: what the group offers to order. Invented.

const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const forms = async (page: Page) => (await call<{ forms: OrderForm[] }>(page, "GET", "/v1/family/order-forms")).forms;
const orderOf = async (page: Page, member: string) => (await forms(page))[0]?.members.find((m) => m.member.id === member)?.order;
const more = (page: Page, what: string) => button(page, `Añadir uno: ${what}`);
const FLEECE = "Polar del grupo";

test.use({ locale: "es-ES", timezoneId: "Europe/Madrid" });
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date("2026-11-05T19:30:00+01:00")));

test("the invented answers are as the contract says", async ({ page }) => {
  await inside(page, "pedidos");
  for (const family of ["pedidos", "pedido-hecho", "pedido-terminado"]) {
    await call(page, "POST", "/v1/dev/family", { family });
    await page.goto("/pagos");
    await expect(link(page, /Uniforme y polar.*(Hasta|Ya no)/)).toBeVisible();
    for (const form of await forms(page)) expect(problemsWith("FamilyOrderForm", form)).toEqual([]);
  }
});

test("from the payments to the order and its payment", async ({ page }) => {
  await inside(page, "pedidos");
  await page.goto("/pagos");
  await expect(page.getByRole("heading", { name: "Pedir al grupo" })).toBeVisible();
  await noViolations(page);
  await link(page, /Uniforme y polar/).click();
  await expect(title(page, "Uniforme y polar")).toBeVisible();
  await noViolations(page);
  await link(page, /Pedir para Nora/).click();
  await expect(title(page, "Pedido para Nora")).toBeVisible();
  await expect(button(page, "Hacer el pedido")).toBeDisabled();
  await more(page, FLEECE).click();
  await more(page, "Pañoleta").click();
  await more(page, "Pañoleta").click();
  // Nothing is sent without the size.
  const sent = recordRequests(page);
  await button(page, "Hacer el pedido").click();
  await expect(page.getByText("Elige la talla: Polar del grupo.")).toBeVisible();
  expect(sent.filter((r) => r.url.endsWith("/orders"))).toHaveLength(0);
  await page.getByRole("radio", { name: "M", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /37\s€/ })).toBeVisible();
  await noViolations(page);
  await button(page, "Hacer el pedido").click();
  await expect(title(page, "Pedido hecho")).toBeFocused();
  await expect(page.getByText(/1 × Polar del grupo, talla M y 2 × Pañoleta: 37\s€/)).toBeVisible();
  await noViolations(page);
  expect(await writtenDown(page)).not.toMatch(/Polar|Pañoleta|Nora/);
  await button(page, "Pagar ahora").click();
  await expect(title(page, "Uniforme y polar")).toBeVisible();
  await expect(page.getByText(/^37\s€$/).first()).toBeVisible();
  await link(page, "Ver el pedido").click();
  await expect(page).toHaveURL(new RegExp(`/pagos/pedidos/${ORDER_FORM}$`));
  await expect(link(page, "Pagar el pedido de Nora")).toBeVisible();
});

test("two sizes of the same, and never the same one twice", async ({ page }) => {
  await inside(page, "pedidos");
  await page.goto(formAt(`/pedir/${NORA}`));
  await more(page, FLEECE).click();
  await page.getByRole("radio", { name: "S", exact: true }).click();
  await button(page, `Añadir otra talla: ${FLEECE}`).click();
  const second = page.getByRole("radiogroup").nth(1);
  await expect(second.getByRole("radio", { name: "S", exact: true })).toHaveCount(0);
  await second.getByRole("radio", { name: "L", exact: true }).click();
  await noViolations(page);
  await button(page, "Hacer el pedido").click();
  await expect(title(page, "Pedido hecho")).toBeVisible();
  expect((await orderOf(page, NORA))?.lines.map((l) => l.size)).toEqual(["S", "L"]);
  await button(page, "Pedir también para Mario").click();
  await expect(title(page, "Pedido para Mario")).toBeVisible();
});

test("trying again after losing the connection makes only one order", async ({ page }) => {
  await inside(page, "pedidos");
  await page.goto(formAt(`/pedir/${NORA}`));
  await more(page, "Pañoleta").click();
  // It arrives, but the answer is lost.
  await page.route("**/order-forms/*/orders", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await button(page, "Hacer el pedido").click();
  await expect(page.getByText(/^No hay conexión/)).toBeVisible();
  await page.unroute("**/order-forms/*/orders");
  await button(page, "Hacer el pedido").click();
  await expect(title(page, "Pedido hecho")).toBeVisible();
  expect((await orderOf(page, NORA))?.totalCents).toBe(600);
});

test("if the price changes meanwhile, it is seen before ordering", async ({ page }) => {
  await inside(page, "pedidos");
  await page.goto(formAt(`/pedir/${NORA}`));
  await more(page, FLEECE).click();
  await page.getByRole("radio", { name: "M", exact: true }).click();
  await orderMeanwhile(page, { price: 2700 });
  await button(page, "Hacer el pedido").click();
  await expect(page.getByText(/^El grupo ha cambiado algo de este pedido/)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /27\s€/ })).toBeVisible();
  expect(await orderOf(page, NORA)).toBeUndefined();
  await button(page, "Hacer el pedido").click();
  await expect(title(page, "Pedido hecho")).toBeVisible();
});

test("if it is closed or somebody else ordered first, it says so and orders nothing", async ({ page }) => {
  await inside(page, "pedidos");
  await page.goto(formAt(`/pedir/${NORA}`));
  await more(page, "Pañoleta").click();
  await orderMeanwhile(page, { orderFor: NORA });
  await button(page, "Hacer el pedido").click();
  await expect(title(page, "Ya hay un pedido")).toBeVisible();
  await noViolations(page);
  await link(page, "Ver el pedido").click();
  await expect(page.getByText("1 × Pañoleta")).toBeVisible();
  await page.goto(formAt(`/pedir/${MARIO}`));
  await more(page, "Pañoleta").click();
  await orderMeanwhile(page, { close: true });
  await button(page, "Hacer el pedido").click();
  await expect(title(page, "El plazo para pedir ha terminado")).toBeVisible();
  expect(await orderOf(page, MARIO)).toBeUndefined();
});

test("is changed, and cancelled only after saying so", async ({ page }) => {
  await inside(page, "pedido-hecho");
  await page.goto(formAt());
  await link(page, "Cambiar o cancelar el pedido de Nora").click();
  await expect(page.getByRole("radio", { name: "M", exact: true })).toBeChecked();
  await page.getByRole("radio", { name: "L", exact: true }).click();
  await button(page, "Quitar uno: Pañoleta").click();
  await button(page, "Guardar los cambios").click();
  await expect(title(page, "Pedido cambiado")).toBeVisible();
  expect(await orderOf(page, NORA)).toMatchObject({ version: 2, totalCents: 3100, lines: [{ size: "L" }, { quantity: 1 }] });
  await button(page, "Ver el pedido").click();
  await link(page, "Cambiar o cancelar el pedido de Nora").click();
  await button(page, "Cancelar el pedido").click();
  await expect(title(page, "¿Cancelar el pedido de Nora?")).toBeVisible();
  await noViolations(page);
  await button(page, "Dejarlo como está").click();
  await expect(title(page, "Cambiar el pedido de Nora")).toBeVisible();
  await button(page, "Cancelar el pedido").click();
  await button(page, "Cancelar el pedido").click();
  await expect(link(page, /Pedir para Nora/)).toBeVisible();
  expect(await orderOf(page, NORA)).toBeUndefined();
});

test("once its proof is sent it is no longer changed", async ({ page }) => {
  await inside(page, "pedido-hecho");
  await page.goto(formAt(`/pedir/${NORA}`));
  await button(page, "Quitar uno: Pañoleta").click();
  await treasuryDoes(page, { id: ORDER_PAYMENT, sentByOther: true });
  await button(page, "Guardar los cambios").click();
  await expect(title(page, "Este pedido ya no se puede cambiar")).toBeVisible();
  await link(page, "Ver el pedido").click();
  await expect(page.getByText("Pago en revisión")).toBeVisible();
  await expect(link(page, /Cambiar o cancelar/)).toHaveCount(0);
});

test("if what can be ordered does not load, the payments are there all the same", async ({ page }) => {
  await inside(page, "pedidos");
  await page.route("**/v1/family/order-forms", (route) => route.abort());
  await page.goto("/pagos");
  await expect(link(page, /Cuota de ronda/)).toBeVisible();
  await expect(page.getByText("No han cargado los pedidos del grupo")).toBeVisible();
});

test("without connection it can be chosen but not sent", async ({ page, context }) => {
  await inside(page, "pedidos");
  await page.goto(formAt(`/pedir/${NORA}`));
  await more(page, "Pañoleta").click();
  await context.setOffline(true);
  await expect(page.getByText(/^Sin conexión\. Puedes elegir/)).toBeVisible();
  await expect(button(page, "Hacer el pedido")).toBeDisabled();
});
