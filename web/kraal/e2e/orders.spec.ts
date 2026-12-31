import { expect, test, type Page } from "@playwright/test";
import { orderFormId } from "../lib/fake/orders";
import { chooseFilter, expectNoAxeProblems, open, setDay, simulate, startChoosing, MONEY_DAY } from "./helpers";

// Package 15: what families can order, paying in parts, and one transfer that pays several of them.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const press = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true }).click();
const choose = async (page: Page, ...names: string[]) => {
  await startChoosing(page);
  for (const name of names) await page.getByRole("checkbox", { name: `Seleccionar a ${name}` }).click();
};

test.describe("an order form", () => {
  test("what there is to buy, and handing over several at once", async ({ page }) => {
    await open(page, "pedido");
    await expect(main(page)).toContainText(/9 unidades.*Polar del grupo3.*10-12: 1/);
    await choose(page, "Lola Vidal", "Mario Molina");
    await press(page, "Marcar como entregado");
    await expect(page.getByText("2 pedidos marcados como entregados.")).toBeVisible();
    await expect(row(page, "Lola Vidal")).toContainText("Entregado");
    // It can be undone.
    await choose(page, "Lola Vidal");
    await press(page, "Quitar la entrega");
    await expect(page.getByText("1 pedido vuelve a estar por entregar.")).toBeVisible();
    await chooseFilter(page, "Mostrar", "Por entregar");
    await expect(page.getByRole("row")).toHaveCount(2);
  });

  test("cancelling one that is paid says that there is a refund to do", async ({ page }) => {
    await open(page, "pedido");
    await choose(page, "Lola Vidal");
    await press(page, "Cancelar el pedido");
    await expect(dialog(page)).toContainText("quedará una devolución por anotar en Pagos");
    await dialog(page).getByRole("button", { name: "Cancelar el pedido" }).click();
    await expect(page.getByText("Cancelado el pedido de Lola Vidal. Ha quedado una devolución por anotar.")).toBeVisible();
    await row(page, "Lola Vidal").getByRole("link").click();
    await expect(main(page)).toContainText("Estaba pagado y se canceló el pedido.");
  });

  test("closing it, and what happens to what was ordered", async ({ page }) => {
    await open(page, "pedido");
    await press(page, "Cerrar el pedido");
    await dialog(page).getByLabel("Lo que ya está pedido").selectOption({ label: "Cancelar lo que no está pagado" });
    await expectNoAxeProblems(page);
    await dialog(page).getByRole("button", { name: "Cerrar el pedido" }).click();
    await expect(page.getByText("Pedido cerrado. Lo que no estaba pagado queda cancelado.")).toBeVisible();
    await expect(row(page, "Aitor Ruiz")).toContainText("Cancelado");
    await expect(main(page).getByRole("link", { name: "Editar" })).toHaveCount(0);
    await page.goto(`/pagos/pedidos/${orderFormId(1)}/editar`);
    await expect(main(page)).toContainText("Este pedido ya está cerrado");
  });

  test("making one, saying what is missing", async ({ page }) => {
    await open(page, "pedidos");
    await page.getByRole("link", { name: "Nuevo pedido" }).click();
    await press(page, "Abrir el pedido");
    await expect(main(page)).toContainText("Escribe el título.");
    await expect(main(page).getByLabel("Título")).toBeFocused();
    await main(page).getByLabel("Título").fill("Sudaderas");
    await main(page).getByLabel("Se puede pedir hasta").fill("2026-11-20");
    await main(page).getByLabel("Se paga hasta").fill("2026-11-30");
    await main(page).getByLabel("Artículo", { exact: true }).fill("Sudadera");
    await main(page).getByLabel("Precio, en euros").fill("18,50");
    await main(page).getByLabel("Tallas").fill("S, M, L");
    await expect(main(page)).toContainText(/Puedes pedir hasta el 20 nov.*Sudadera18,50\s€/);
    await expectNoAxeProblems(page);
    await press(page, "Abrir el pedido");
    await expect(page.getByRole("heading", { level: 1, name: "Sudaderas" })).toBeVisible();
    await expect(page.getByText("Nadie ha pedido nada aún")).toBeVisible();
  });

  test("if a colleague has changed it, what was written stays", async ({ page }) => {
    await open(page, "pedido-editar");
    await main(page).getByLabel("Título").fill("Uniforme");
    await simulate(page, { scenario: "overtaken" });
    await press(page, "Guardar cambios");
    await expect(main(page).getByRole("alert")).toContainText("Otra persona del kraal ha cambiado este pedido");
    await press(page, "Seguir");
    await expect(main(page).getByLabel("Título")).toHaveValue("Uniforme");
    await expect(main(page).getByLabel("Se puede pedir hasta")).toHaveValue("2026-11-19");
    await press(page, "Guardar cambios");
    await expect(page.getByRole("heading", { level: 1, name: "Uniforme", exact: true })).toBeVisible();
  });

  test("only for whoever handles the money", async ({ page }) => {
    await setDay(page, MONEY_DAY);
    await simulate(page, { persona: "secretary" });
    for (const path of ["", "/nuevo", `/${orderFormId(1)}`, `/${orderFormId(1)}/editar`]) {
      await page.goto(`/pagos/pedidos${path}`);
      await expect(main(page).getByRole("alert")).toContainText("Tu cargo no permite hacer esto.");
    }
  });
});

test.describe("in parts", () => {
  test("one transfer that pays the three parts is looked for whole and answered once", async ({ page }) => {
    await open(page, "justificantes");
    await main(page).getByRole("link", { name: /Nora Molina/ }).or(main(page).getByRole("button", { name: /Nora Molina/ })).first().click();
    await expect(main(page)).toContainText("Nora Molina: Cuota de ronda, 3 plazos");
    await expect(main(page)).toContainText(/162\s€/);
    await press(page, "Marcar pagados los 3");
    await expect(page.getByText(/^Pagado\. El recibo 2026\/0064/)).toBeVisible();
    await page.goto(`/pagos/quien-ha-pagado`);
    await chooseFilter(page, "Qué", "Cuota de ronda");
    await expect(row(page, "Nora Molina")).toContainText(/Pagado.*Pagado.*Pagado.*0\s€/);
  });

  test("an activity: equal parts to begin with, and they have to add up", async ({ page }) => {
    await setDay(page, MONEY_DAY);
    await page.goto("/actividades/nueva");
    await main(page).getByLabel("Precio por persona, en euros").fill("290");
    await press(page, "Dejar pagarla a plazos");
    const amounts = main(page).getByLabel("Importe", { exact: true });
    await expect(amounts).toHaveCount(2);
    await expect(amounts.first()).toHaveValue("145");
    await main(page).getByLabel("Nombre").fill("Campamento");
    await page.getByRole("checkbox", { name: "Tropa" }).click();
    await main(page).getByLabel("Empieza").fill("2027-04-02");
    await main(page).getByLabel("Lugar").fill("Refugio");
    await main(page).getByLabel("Plazo 1, hasta").fill("2027-03-15");
    await main(page).getByLabel("Plazo 2, hasta").fill("2027-04-30");
    await amounts.first().fill("100");
    await expect(main(page)).toContainText(/Suman 245\s€/);
    await press(page, "Guardar borrador");
    await expect(main(page)).toContainText("Los plazos no suman el precio.");
    await amounts.last().fill("190");
    await expectNoAxeProblems(page);
    await press(page, "Guardar borrador");
    await expect(page.getByText(/^Borrador guardado/)).toBeVisible();
    await page.reload();
    await expect(amounts.last()).toHaveValue("190");
  });
});
