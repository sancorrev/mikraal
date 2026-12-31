import { expect, test, type Page } from "@playwright/test";
import { feeId } from "../lib/fake/payments";
import { chooseFilter, expectNoAxeProblems, open, setDay, simulate, startChoosing, watchForLeaks, MONEY_DAY, PAYER } from "./helpers";

// Package 17: who has paid, marking it by hand, and the income and expenses of the round.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const press = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: true }).click();
const asked = (page: Page, name: string) => dialog(page).getByLabel(name, { exact: true });
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).click();
const choose = async (page: Page, ...names: string[]) => {
  await startChoosing(page);
  for (const name of names) await page.getByRole("checkbox", { name: `Seleccionar a ${name}` }).click();
};

test.describe("who has paid", () => {
  test("a column for each part, and what nobody is asked for", async ({ page }) => {
    await open(page, "quien-ha-pagado-cuota");
    await expect(main(page)).toContainText(/480\s€ de 1\.788\s€/);
    await expect(row(page, "Sara Benet")).toContainText(/Pagado · en mano.*0\s€/);
    await expect(row(page, "Julia Roca")).toContainText(/Ya no está en el grupo.*Pagado.*No se le pide.*No se le pide/);
    await expect(row(page, "Hugo Marín")).toContainText(/Por revisar.*Pendiente.*Pendiente.*180\s€/);
  });

  test("what is looked at stays in the address, and each filter narrows it down", async ({ page }) => {
    await open(page, "quien-ha-pagado");
    await chooseFilter(page, "Qué", "Matrícula");
    await expect(page).toHaveURL(new RegExp(`quien-ha-pagado/${feeId(2)}$`));
    await expect(page.getByRole("row")).toHaveCount(4);
    await row(page, "Lola Vidal").getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: "Lola Vidal" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("row")).toHaveCount(4);
    await chooseFilter(page, "Cómo va", "Fuera de plazo");
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(main(page)).toContainText("1 de 3 personas");
    await page.getByRole("searchbox").fill("zzz");
    await expect(page.getByText("Nadie con eso")).toBeVisible();
  });

  test("several at once, one part of each, and they see it paid", async ({ page }) => {
    await open(page, "quien-ha-pagado-cuota");
    await choose(page, "Irene Pardo", "Marc Oliva");
    await press(page, "Marcar como pagado");
    await expect(dialog(page)).toContainText("Marc Oliva e Irene Pardo: Cuota de ronda");
    await asked(page, "Cuándo se recibió").fill("2026-11-20");
    await confirm(page, "Marcar 108 € como pagados");
    await expect(dialog(page)).toContainText("Esa fecha aún no ha llegado.");
    await asked(page, "Cuándo se recibió").fill("2026-11-02");
    await dialog(page).getByRole("button", { name: "En mano" }).or(dialog(page).getByRole("radio", { name: "En mano" })).click();
    await expectNoAxeProblems(page);
    await confirm(page, "Marcar 108 € como pagados");
    await expect(page.getByText(/^108\s€ marcados como pagados\. Cada familia ya tiene su recibo\.$/)).toBeVisible();
    await expect(row(page, "Irene Pardo")).toContainText(/Pagado · en mano.*Pendiente.*Pendiente.*120\s€/);
    await expect(main(page)).toContainText(/588\s€ de 1\.788\s€/);
  });

  test("a proof that waits is answered first, and what is all paid cannot be marked", async ({ page }) => {
    await open(page, "quien-ha-pagado-cuota");
    await choose(page, "Hugo Marín");
    await press(page, "Marcar como pagado");
    await expect(dialog(page)).toContainText("Lo que tiene un justificante por revisar no se marca");
    await expect(asked(page, "Qué se ha pagado").locator("option")).toHaveText([/^Plazo 2, 60\s€$/, /^Plazo 3, 60\s€$/, /^Todo lo que queda, 120\s€$/]);
    await confirm(page, "Cancelar");
    await choose(page, "Hugo Marín", "Sara Benet");
    await press(page, "Marcar como pagado");
    await expect(dialog(page)).toContainText("No hay nada que marcar");
  });

  test("if a colleague was first, nothing is marked and what was written stays", async ({ page }) => {
    await open(page, "quien-ha-pagado-cuota");
    await choose(page, "Irene Pardo");
    await press(page, "Marcar como pagado");
    await asked(page, "Nota para tesorería (opcional)").fill("En la reunión");
    await simulate(page, { scenario: "overtaken" });
    await confirm(page, "Marcar 60 € como pagados");
    await expect(dialog(page)).toContainText("No se ha marcado ninguno.");
    await expect(asked(page, "Nota para tesorería (opcional)")).toHaveValue("En la reunión");
  });

  test("the file for a spreadsheet", async ({ page }) => {
    await open(page, "quien-ha-pagado-cuota");
    const saved = page.waitForEvent("download");
    await press(page, "Descargar para Excel");
    expect((await saved).suggestedFilename()).toBe("Quién ha pagado, Cuota de ronda.csv");
    await expect(page.getByText(/^Archivo descargado\./)).toBeVisible();
  });

  test("the names stay out of the browser's storage and of the addresses", async ({ page }) => {
    const leaks = watchForLeaks(page, /Benet|Pardo/);
    await open(page, "quien-ha-pagado-cuota");
    await row(page, "Irene Pardo").getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: "Irene Pardo" })).toBeVisible();
    expect(await leaks()).toEqual([]);
  });

  test("only for whoever handles the money", async ({ page }) => {
    await setDay(page, MONEY_DAY);
    await simulate(page, { persona: "secretary" });
    for (const path of ["/pagos/quien-ha-pagado", `/pagos/quien-ha-pagado/persona/${PAYER}`, "/pagos/ingresos-y-gastos"]) {
      await page.goto(path);
      await expect(main(page).getByRole("alert")).toContainText("Tu cargo no permite hacer esto.");
    }
  });
});

test.describe("one person", () => {
  test("marking one part, and undoing it with its reason", async ({ page }) => {
    await open(page, "pagos-de-una-persona");
    await press(page, "Marcar como pagado: Cuota de ronda, plazo 2");
    await confirm(page, "Marcar 60 € como pagados");
    await expect(page.getByText(/^60\s€ marcados como pagados/)).toBeVisible();
    await expect(main(page)).toContainText("4 de 5 pagados");
    await press(page, "Deshacer Cuota de ronda, plazo 2");
    await expect(dialog(page)).toContainText("2026/0064");
    await confirm(page, "Deshacer el pago");
    await expect(dialog(page)).toContainText("Escribe el motivo.");
    await dialog(page).getByRole("textbox").fill("Era de otra familia");
    await expectNoAxeProblems(page);
    await confirm(page, "Deshacer el pago");
    await expect(page.getByText("Pago deshecho. La familia vuelve a verlo por pagar.")).toBeVisible();
    await expect(main(page)).toContainText("3 de 5 pagados");
    await main(page).getByRole("link", { name: "Cuota de ronda, plazo 2" }).click();
    await expect(main(page)).toContainText(/Marcado a mano.*Lo marcó .* Recibo 2026\/0064\..*Deshecho el 3 nov 2026, recibo anulado: Era de otra familia/);
    await expect(main(page)).toContainText("El kraal deshizo el pago");
  });

  test("from the payment itself", async ({ page }) => {
    await open(page, "pagos");
    await row(page, "Leo Navarro").getByRole("link").click();
    await press(page, "Marcar como pagado");
    await confirm(page, "Marcar 60 € como pagados");
    await expect(main(page)).toContainText("Pagado el 3 nov 2026");
    await expect(main(page).getByRole("button", { name: "Deshacer el pago" })).toBeVisible();
  });
});

test.describe("income and expenses", () => {
  test("what families pay counts by itself, and the voided does not", async ({ page }) => {
    await open(page, "ingresos-y-gastos");
    await expect(main(page)).toContainText(/\+\s731,50\s€/);
    await expect(main(page)).toContainText(/Pagos de familias\+\s686\s€/);
    await expect(row(page, "Salida al planetario")).toContainText(/12\s€.*96\s€.*−\s84\s€/);
    await expect(main(page)).toContainText("Anulado: El importe estaba mal");
  });

  test("writing one down, saying what is missing, and voiding it", async ({ page }) => {
    await open(page, "ingresos-y-gastos");
    await page.getByRole("button", { name: "Apuntar gasto o ingreso" }).click();
    await confirm(page, "Apuntar");
    await expect(dialog(page)).toContainText("Escribe el concepto.");
    await expect(asked(page, "Concepto")).toBeFocused();
    await asked(page, "Concepto").fill("Comida de la acampada");
    await asked(page, "Importe, en euros").fill("87,50");
    await asked(page, "De qué es").selectOption({ label: "Acampada de otoño" });
    await expectNoAxeProblems(page);
    await confirm(page, "Apuntar");
    await expect(page.getByText(/^Gasto apuntado: Comida de la acampada, 87,50\s€\.$/)).toBeVisible();
    await expect(main(page)).toContainText(/\+\s644\s€/);
    await expect(row(page, "Acampada de otoño")).toContainText(/−\s87,50\s€/);
    await press(page, "Anular Comida de la acampada");
    await dialog(page).getByRole("textbox").fill("Lo pagó otra persona");
    await confirm(page, "Anular");
    await expect(page.getByText("Anulado. Ya no cuenta.")).toBeVisible();
    await expect(main(page)).toContainText(/\+\s731,50\s€/);
  });

  test("another round is only looked at", async ({ page }) => {
    await open(page, "ingresos-y-gastos");
    await chooseFilter(page, "Ronda", "2025–26");
    await expect(page.getByText("Rastrillo de primavera")).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Apuntar|Anular)/ })).toHaveCount(0);
  });
});
