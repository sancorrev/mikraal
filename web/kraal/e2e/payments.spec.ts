import { expect, test, type Page } from "@playwright/test";
import { chooseFilter, expectNoAxeProblems, open, PAYMENT, recordRequests, setDay, simulate, watchForLeaks, MONEY_DAY } from "./helpers";

// Package 13, from the kraal's side: what is asked for, what came in and what waits for the treasury.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const button = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: true });
const link = (page: Page, name: string | RegExp) => main(page).getByRole("link", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const field = (page: Page, name: string) => main(page).getByLabel(name, { exact: true });
const asked = (page: Page, name: string) => dialog(page).getByLabel(name, { exact: true });
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).click();
const tray = (page: Page) => main(page).getByRole("navigation");

async function visit(page: Page, path: string, who: Parameters<typeof simulate>[1] = {}) {
  await setDay(page, MONEY_DAY);
  await simulate(page, who);
  await page.goto(path);
}

test.describe("the list", () => {
  test("what waits first, and each payment with its state", async ({ page }) => {
    await open(page, "pagos");
    await expect(main(page)).toContainText(/Justificantes3Por revisar.*Planes de pago2Por confirmar.*Devoluciones1Por anotar.*Por cobrar334\s€8 pagos.*Fuera de plazo34\s€2 pagos/);
    await expect(page.getByRole("row")).toHaveCount(16);
    await expect(row(page, "Alba Ferrer")).toContainText(/Acampada de otoño.*ACA26-K2M-8GT.*10 nov.*18\s€.*Falta justificante/);
    await expect(row(page, "Unai Soto")).toContainText("Por devolver");
  });

  test("the server searches, once whoever writes stops", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "pagos");
    const before = count(/GET .*\/payments$/);
    await page.getByRole("searchbox").pressSequentially("cut26m4t", { delay: 20 });
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(row(page, "Hugo Marín")).toBeVisible();
    expect(count(/GET .*\/payments$/) - before).toBeLessThanOrEqual(2);
    await page.getByRole("searchbox").fill("zzz");
    await expect(page.getByText("Ningún pago con eso")).toBeVisible();
    await page.getByRole("searchbox").fill("");
    await chooseFilter(page, "Estado", "Pagados");
    await expect(page.getByRole("row")).toHaveCount(4);
  });

  test("the refunds are in the list itself, and a proof opens where it is answered", async ({ page }) => {
    await open(page, "pagos");
    await button(page, "Devoluciones").click();
    await expect(page.getByRole("row")).toHaveCount(2);
    await chooseFilter(page, "Estado", "Todos");
    await row(page, "Vera Costa").getByRole("link").first().click();
    await expect(page).toHaveURL(/pagos\/justificantes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: "Vera Costa: Acampada de otoño" })).toBeVisible();
  });

  test("asking one family, saying what is missing", async ({ page }) => {
    await open(page, "pagos");
    await page.getByRole("button", { name: "Pedir un pago" }).click();
    await confirm(page, "Pedir el pago");
    await expect(dialog(page)).toContainText("Escribe el concepto.");
    await expect(asked(page, "Concepto")).toBeFocused();
    await asked(page, "Educando").selectOption({ label: "Leo Navarro (Tropa)" });
    await asked(page, "Concepto").fill("Saco de dormir");
    await asked(page, "Importe, en euros").fill("20,5");
    await asked(page, "Fecha límite").fill("2026-11-01");
    await confirm(page, "Pedir el pago");
    await expect(dialog(page)).toContainText("Esa fecha ya ha pasado.");
    await asked(page, "Fecha límite").fill("2026-11-30");
    await expectNoAxeProblems(page);
    await confirm(page, "Pedir el pago");
    await expect(page.getByText("Pago pedido a la familia de Leo Navarro. Ya lo tiene en la app.")).toBeVisible();
    await expect(row(page, "Saco de dormir")).toContainText(/20,50\s€.*Pendiente/);
  });

  test("with no account there is only one thing to do", async ({ page }) => {
    await visit(page, "/pagos", { scenario: "no-account" });
    await expect(main(page)).toContainText("Falta la cuenta del grupo.");
    await expect(page.getByRole("button", { name: "Pedir un pago" })).toHaveCount(0);
    await link(page, "Añadir la cuenta").click();
    await expect(heading(page, "Cuenta y descuento")).toBeVisible();
    await expect(main(page)).toContainText("Todavía no hay ninguna.");
  });

  test("only whoever handles the money sees it", async ({ page }) => {
    await visit(page, "/pagos", { persona: "secretary" });
    await expect(main(page).getByRole("alert")).toContainText("Tu cargo no permite hacer esto.");
    await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Pagos" })).toHaveCount(0);
    await visit(page, "/", { persona: "treasurer" });
    await expect(page).toHaveURL(/\/pagos$/);
    await expect(row(page, "Nora Molina")).toBeVisible();
  });
});

test.describe("the proofs", () => {
  test("marking it as paid goes on to the next one, until all are looked at", async ({ page }) => {
    await open(page, "justificantes");
    await expect(main(page)).toContainText("El justificante solo no basta: comprueba que el dinero ha llegado.");
    await expect(page.getByText("Página 1 de 2")).toBeVisible();
    await button(page, "Marcar pagados los 3").click();
    await expect(page.getByText("Pagado. El recibo 2026/0064 ya está en la app de la familia de Nora Molina.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hugo Marín: Cuota de ronda, 1 de 3" })).toBeVisible();
    await button(page, "Pedir otro justificante").click();
    await expect(dialog(page)).toContainText("Si el dinero ya ha llegado, no hace falta: márcalo pagado.");
    await dialog(page).getByRole("textbox").fill("No se ve la fecha.");
    await confirm(page, "Pedir otro");
    await expect(page.getByText("Pedido otro justificante. La familia de Hugo Marín ya lo tiene en la app.")).toBeVisible();
    await button(page, "Marcar pagado").click();
    await expect(page.getByText("Todo revisado")).toBeVisible();
    await expect(page).toHaveURL(/justificantes$/);
  });

  test("each is opened once, and the reference is copied", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const count = recordRequests(page);
    await open(page, "justificantes");
    await expect(page.getByText("Página 1 de 2")).toBeVisible();
    expect(count(/proofs\/.*link$/)).toBe(1);
    await button(page, "Copiar la referencia").click();
    await expect(page.getByText("Referencia copiada.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("CUT26-LHC-7QD");
  });

  test("if a colleague answers first, it says so and goes on", async ({ page }) => {
    await open(page, "justificantes");
    await simulate(page, { scenario: "overtaken" });
    await button(page, "Marcar pagados los 3").click();
    await expect(page.getByText("Este justificante ya tiene respuesta.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hugo Marín: Cuota de ronda, 1 de 3" })).toBeVisible();
  });

  test("the bell leads to them", async ({ page }) => {
    await visit(page, "/censo");
    await page.getByRole("button", { name: /^Pendiente de tu decisión:/ }).click();
    await dialog(page).getByRole("link", { name: /Justificantes por revisar/ }).click();
    await expect(tray(page).or(main(page))).toContainText(["Nora Molina"]);
  });
});

test.describe("one payment", () => {
  test("paid: what the family sent, its receipt and what has happened", async ({ page }) => {
    await open(page, "pago");
    await expect(main(page)).toContainText(/Pagado el 13 oct 2026/);
    const saved = page.waitForEvent("download");
    await button(page, "Descargar el recibo").click();
    expect((await saved).suggestedFilename()).toBe("Recibo 2026_0041.pdf");
    await main(page).getByRole("button", { name: /^Abrir el justificante/ }).click();
    const viewer = page.getByRole("region", { name: "Justificante de Sara Benet" });
    await expect(viewer).toBeFocused();
    await viewer.getByRole("button", { name: "Cerrar el archivo" }).click();
    await expect(main(page).getByRole("button", { name: /^Abrir el justificante/ })).toBeFocused();
  });

  test("a refund is written down once", async ({ page }) => {
    await open(page, "devolucion");
    await button(page, "Ya está devuelto").click();
    await confirm(page, "Anotar la devolución");
    await expect(page.getByText(/^Anotado: 12\s€ devueltos a la familia de Unai Soto\.$/)).toBeVisible();
    await expect(button(page, "No se devuelve")).toHaveCount(0);
    await expect(main(page)).toContainText(/Qué ha pasadoEl kraal devolvió el dinero/);
  });

  test("not asking for it any more", async ({ page }) => {
    await visit(page, `/pagos/${PAYMENT.pending}`);
    await button(page, "Dejar de pedirlo").click();
    await expect(dialog(page)).toContainText(/Dejar de pedir 54\s€ a la familia de Mario Molina/);
    await confirm(page, "Dejar de pedirlo");
    await expect(page.getByText("Pago anulado. La familia ya no lo ve.")).toBeVisible();
    await expect(button(page, "Dejar de pedirlo")).toHaveCount(0);
  });

  test("with a proof waiting, it leads to its review", async ({ page }) => {
    await visit(page, `/pagos/${PAYMENT.inReview}`);
    await expect(button(page, "Dejar de pedirlo")).toHaveCount(0);
    await link(page, "Revisarlo").click();
    await expect(heading(page, "Justificantes por revisar")).toBeVisible();
  });
});

test.describe("the fees", () => {
  const write = async (page: Page) => {
    await field(page, "Concepto").fill("Cuota de primavera");
    await field(page, "Importe total, en euros").fill("100");
    await field(page, "Fecha límite").fill("2026-11-15");
    for (const [at, date] of ["2027-01-31", "2027-04-30"].entries()) {
      await button(page, "Añadir un plazo").click();
      await field(page, `Plazo ${at + 2}, hasta`).fill(date);
    }
  };

  test("what each one would pay is seen while it is written, and it is asked for at once", async ({ page }) => {
    await open(page, "cuota-nueva");
    await expect(main(page)).toContainText("aquí verás cuánto paga cada uno");
    await button(page, "Crear la cuota").click();
    await expect(field(page, "Concepto")).toBeFocused();
    await write(page);
    await expect(main(page)).toContainText(/Dos hermanos90\s€15 nov30\s€31 ene30\s€30 abr30\s€2 educandos/);
    await expect(main(page).getByText(/^33,34\s€$/).first()).toBeVisible();
    await expectNoAxeProblems(page);
    await button(page, "Crear y pedir a 14 educandos").click();
    await expect(heading(page, "Cuota de primavera")).toBeVisible();
    await expect(main(page)).toContainText(/Plazo 1, hasta el 15 nov 202633,34\s€/);
    await page.goto("/pagos/cuotas/nueva");
    await expect(field(page, "Concepto")).toHaveValue("");
  });

  test("the dates go in order, and only some sections can be asked", async ({ page }) => {
    await open(page, "cuota-nueva");
    await write(page);
    await field(page, "Plazo 2, hasta").fill("2026-11-10");
    await button(page, /^Crear/).click();
    await expect(main(page)).toContainText("Tiene que ser posterior al plazo de antes.");
    await expect(field(page, "Plazo 2, hasta")).toBeFocused();
    await button(page, "Quitar el plazo 2").click();
    const only = (name: string) => main(page).getByRole("checkbox", { name, exact: true });
    await only("Todas las secciones").click();
    await only("Tropa").click();
    await expect(only("Tropa")).toBeChecked();
    await expect(only("Manada")).not.toBeChecked();
    await expect(button(page, /^Crear y pedir a [1-9] educandos$/)).toBeVisible();
  });

  test("what was being written is still there after going elsewhere", async ({ page }) => {
    await open(page, "cuota-nueva");
    await field(page, "Concepto").fill("Seguro");
    await page.getByRole("navigation", { name: "Ruta" }).getByRole("link", { name: "Cuotas" }).click();
    await page.getByRole("link", { name: "Nueva cuota" }).click();
    await expect(field(page, "Concepto")).toHaveValue("Seguro");
    await button(page, "Empezar de cero").click();
    await expect(field(page, "Concepto")).toHaveValue("");
  });

  test("closing it, also with what nobody has paid", async ({ page }) => {
    await open(page, "cuota");
    await button(page, "Cerrar la cuota").click();
    await dialog(page).getByRole("checkbox").click();
    await confirm(page, "Cerrar la cuota");
    await expect(page.getByText("Cuota cerrada. Lo que faltaba por pagar está anulado.")).toBeVisible();
    await expect(main(page)).toContainText("Cerrada: ya no se le pide");
  });
});

test.describe("the plans of whoever has just joined", () => {
  test("adjusted with a reason, and then confirmed", async ({ page }) => {
    await open(page, "planes");
    await expect(row(page, "Cuota de ronda, 2 de 3")).toContainText(/31 ene.*60\s€.*−6\s€.*54\s€/);
    await button(page, "Ajustar").click();
    await confirm(page, "Guardar los cambios");
    await expect(dialog(page)).toContainText("No has cambiado ningún pago.");
    await dialog(page).getByRole("group", { name: "Matrícula" }).getByLabel("Se pide, en euros").fill("0");
    await confirm(page, "Guardar los cambios");
    await expect(dialog(page)).toContainText("Escribe por qué lo cambias.");
    await asked(page, "Motivo, solo para el kraal").fill("Beca del grupo");
    await expectNoAxeProblems(page);
    await confirm(page, "Guardar los cambios");
    await expect(page.getByText("Plan ajustado. Falta confirmarlo.")).toBeVisible();
    await expect(row(page, "Matrícula")).toContainText("No se pide");
    await expect(main(page)).toContainText("Beca del grupo");
    await button(page, "Confirmar el plan").click();
    await expect(page.getByText("Plan confirmado. La familia de Teo Blanco ya ve sus pagos.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lo que pagará Olivia Ramos" })).toBeVisible();
  });

  test("one that a colleague has changed is read again before confirming it", async ({ page }) => {
    await open(page, "planes");
    await simulate(page, { scenario: "overtaken" });
    await button(page, "Confirmar el plan").click();
    await expect(page.getByText("Otra persona ha cambiado este plan. Así está ahora.")).toBeVisible();
    await expect(row(page, "Matrícula")).toContainText("No se pide");
    await button(page, "Confirmar el plan").click();
    await expect(page.getByText("Plan confirmado. La familia de Teo Blanco ya ve sus pagos.")).toBeVisible();
  });
});

test.describe("the account and the discount", () => {
  test("changing the account asks to sign in again, and comes back to it", async ({ page }) => {
    await open(page, "cuenta");
    await button(page, "Cambiar la cuenta").click();
    await confirm(page, "Entrar otra vez");
    await expect(page).toHaveURL(/pagos\/cuenta\/cambiar$/);
    await expect(dialog(page)).toContainText("Al guardar, avisaremos por correo a toda la coordinación.");
    await asked(page, "IBAN").fill("ES91 2100 0418 4502 0005 1333");
    await confirm(page, "Cambiar la cuenta");
    await expect(dialog(page)).toContainText("Ese IBAN no está bien escrito.");
    await expect(asked(page, "IBAN")).toBeFocused();
    await asked(page, "IBAN").fill("es79 2100 0813 6101 2345 6789");
    await confirm(page, "Cambiar la cuenta");
    await expect(page.getByText("Cuenta guardada. Hemos avisado a la coordinación.")).toBeVisible();
    await expect(page).toHaveURL(/pagos\/cuenta$/);
    await expect(main(page)).toContainText("ES79 2100 0813 6101 2345 6789");
  });

  test("if it took too long, it asks again", async ({ page }) => {
    await visit(page, "/pagos/cuenta/cambiar", { scenario: "sign-in-again" });
    await asked(page, "IBAN").fill("ES79 2100 0813 6101 2345 6789");
    await confirm(page, "Cambiar la cuenta");
    await expect(dialog(page)).toContainText("Entra otra vez para cambiar la cuenta");
  });

  test("the discount, never less for whoever has more siblings", async ({ page }) => {
    await open(page, "cuenta");
    await field(page, "Con tres o más, en %").fill("5");
    await button(page, "Guardar el descuento").click();
    await expect(main(page)).toContainText("No puede ser menos que con dos hermanos.");
    await field(page, "Con tres o más, en %").fill("25");
    await button(page, "Guardar el descuento").click();
    await expect(page.getByText("Descuento guardado.")).toBeVisible();
    await expect(field(page, "Con tres o más, en %")).toHaveValue("25");
  });
});

test("the home says how the money goes, only to whoever handles it", async ({ page }) => {
  await visit(page, "/");
  const panel = page.getByRole("region", { name: "Cuotas y pagos" });
  await expect(panel).toContainText(/334\s€por cobrar en 8 pagos.*Justificantes por revisar3.*Pagos fuera de plazo2.*Planes por confirmar2/);
  await panel.getByRole("link", { name: "Planes por confirmar" }).click();
  await expect(heading(page, "Planes de pago por confirmar")).toBeVisible();
  await visit(page, "/", { persona: "section-coordinator" });
  await expect(page.getByText("Buscar un educando")).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test("neither names, references nor the account are kept in the browser", async ({ page }) => {
  const leaks = watchForLeaks(page, /Molina|CUT26|LHC|ES91|Brezo 214/);
  await open(page, "justificantes");
  await expect(page.getByText("Página 1 de 2")).toBeVisible();
  await open(page, "cuenta");
  expect(await leaks()).toEqual([]);
});
