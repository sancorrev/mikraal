import type { Page } from "@playwright/test";
import { activityAt, CHRISTMAS, chooseProof, formAt, NORA, ORDER_PAYMENT, OUTING, PART, PAYMENT, paymentAt, pdf, photo, SOFIA_PRIETO } from "./inside-helpers";
import { heading, shoot, type Shown } from "./shown";

/** 39 to 42, and what 36 and 37 say about paying. */
const on = "2026-11-05T19:30:00+01:00";
const bottom = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
const pays = (name: string, at: string, ready: string, more: Partial<Shown> = {}) => shoot(name, { family: "pagos", at, ready, on, ...more });

pays("39-inicio", "/inicio", "Acampada de otoño");
pays("39-inicio-abajo", "/inicio", "Pagos", { then: bottom });
pays("39-inicio-al-dia", "/inicio", "Pagos", { family: "pagos-al-dia", then: bottom });
pays("39-pagos", "/pagos", "Por pagar");
pays("39-pagos-abajo", "/pagos", "Pagado", { then: bottom });
pays("39-pagos-atencion", "/pagos", "Por pagar", { family: "pagos-atencion" });
pays("39-pagos-al-dia", "/pagos", "Pagado", { family: "pagos-al-dia" });
pays("39-pagos-vacio", "/pagos", "Aún no hay nada por pagar", { family: "actividades" });

pays("40-pago", paymentAt(PAYMENT.nora), "Cuota de ronda");
pays("40-pago-abajo", paymentAt(PAYMENT.nora), "Cuota de ronda", { then: bottom });
pays("40-fuera-de-plazo", paymentAt(PAYMENT.nora), "Cuota de ronda", { family: "pagos-atencion" });
pays("40-cuenta-cambiada", paymentAt(PAYMENT.nora), "La cuenta del grupo ha cambiado", { family: "pagos-cuenta-cambiada" });
pays("40-otro-justificante", paymentAt(PAYMENT.outing), "Hace falta otro justificante", { family: "pagos-atencion" });
pays("40-sin-cuenta", paymentAt(PAYMENT.nora), "Aún no se puede pagar", { family: "pagos-sin-cuenta" });
pays("40-en-revision", paymentAt(PAYMENT.scarf), "Fular de la sección");
pays("40-en-revision-otra", paymentAt(PAYMENT.scarf), "Fular de la sección", { family: "pagos-de-otra-persona" });
pays("40-pagado", paymentAt(PAYMENT.enrolNora), "Matrícula");
pays("40-titular", paymentAt(PAYMENT.nora), "Cuota de ronda", { family: "pagos-titular", as: SOFIA_PRIETO });

const proof = (name: string, more: Partial<Shown> = {}) => pays(name, paymentAt(PAYMENT.nora, "/justificante"), "¿Tienes el justificante?", more);
const send = async (page: Page) => {
  await chooseProof(page, pdf());
  await page.getByRole("button", { name: "Enviar justificante" }).click();
};
proof("41-justificante");
proof("41-justificante-listo", { then: async (page) => { await chooseProof(page, photo()); await page.locator("figure img").waitFor(); } });
proof("41-justificante-pdf", { then: async (page) => { await chooseProof(page, pdf()); await page.locator("figure").waitFor(); } });
proof("41-justificante-error", {
  then: async (page) => {
    await page.route("**/v1/family/payments/*/proofs/*/send", (route) => route.abort());
    await send(page);
    await page.getByText(/^No se ha enviado/).waitFor();
  },
});
proof("42-enviado", { then: async (page) => { await send(page); await heading(page, "Justificante enviado"); } });

pays("36-con-plaza-por-pagar", activityAt(OUTING), "Acampada de otoño");
pays("37-hecho-por-pagar", activityAt(OUTING, "/inscribir"), "¿Quién va?", {
  family: "actividades",
  then: async (page) => {
    for (const name of ["Nora", "Mario"]) await page.getByRole("checkbox", { name, exact: true }).click();
    await page.getByRole("button", { name: "Firmar por Nora y Mario" }).click();
    await heading(page, "Ya tienen plaza");
    await page.getByText(/Tienes hasta el/).waitFor();
  },
});

/** Entire or in parts, and what is ordered: 49 to 51. */
const parts = (name: string, at: string, ready: string, more: Partial<Shown> = {}) => pays(name, at, ready, { family: "plazos", ...more });
const orders = (name: string, at: string, ready: string, more: Partial<Shown> = {}) => pays(name, at, ready, { family: "pedidos", ...more });
const all = (page: Page) => page.getByRole("radio", { name: /^Todo/ }).click();
const add = (page: Page, what: string) => page.getByRole("button", { name: `Añadir uno: ${what}` }).click();
const choose = async (page: Page) => {
  await add(page, "Polar del grupo");
  await page.getByRole("radio", { name: "M", exact: true }).click();
  await add(page, "Pañoleta");
};
parts("39-plazos", "/pagos", "Por pagar");
parts("40-plazos", paymentAt(PART.fee2), "Cuota de ronda");
parts("40-plazos-todo", paymentAt(PART.fee2), "Cuota de ronda", { then: all });
parts("40-plazos-primero", paymentAt(PART.camp1), "Campamento de Navidad");
parts("40-plazos-en-revision", paymentAt(PART.fee2, "/justificante?todo=1"), "¿Tienes el justificante?", {
  then: async (page) => {
    await send(page);
    await page.getByRole("button", { name: "Ver mis pagos" }).click();
    await page.getByRole("link", { name: /plazos 2 y 3 de 3/ }).click();
    await heading(page, "Cuota de ronda");
  },
});
parts("36-a-plazos", activityAt(CHRISTMAS), "Campamento de Navidad");
orders("39-pedir-al-grupo", "/pagos", "Pedir al grupo", { then: bottom });
orders("49-sin-pedir", formAt(), "Uniforme y polar");
orders("49-pedido", formAt(), "Uniforme y polar", { family: "pedido-hecho" });
orders("49-terminado", formAt(), "Uniforme y polar", { family: "pedido-terminado" });
orders("49-titular", formAt(), "Uniforme y polar", { family: "pedidos-titular", as: SOFIA_PRIETO });
orders("49-pago", paymentAt(ORDER_PAYMENT), "Uniforme y polar", { family: "pedido-hecho", then: bottom });
orders("50-vacio", formAt(`/pedir/${NORA}`), "Pedido para Nora");
orders("50-elegido", formAt(`/pedir/${NORA}`), "Pedido para Nora", { then: choose });
orders("50-cambiar", formAt(`/pedir/${NORA}`), "Cambiar el pedido de Nora", { family: "pedido-hecho" });
orders("50-cancelar", formAt(`/pedir/${NORA}`), "Cambiar el pedido de Nora", {
  family: "pedido-hecho",
  then: async (page) => { await page.getByRole("button", { name: "Cancelar el pedido" }).click(); await heading(page, "¿Cancelar el pedido de Nora?"); },
});
orders("51-hecho", formAt(`/pedir/${NORA}`), "Pedido para Nora", {
  then: async (page) => { await choose(page); await page.getByRole("button", { name: "Hacer el pedido" }).click(); await heading(page, "Pedido hecho"); },
});
