import type { Page } from "@playwright/test";
import { activityAt, chooseProof, OUTING, PAYMENT, paymentAt, pdf, photo, SOFIA_PRIETO } from "./inside-helpers";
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
