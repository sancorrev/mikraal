import { test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { NORA } from "./inside-helpers";
import { heading, shoot } from "./shown";

// 30 of docs/diseno/app/propuestas at 390 and 360 and with text at 200 %. They are compared side by side with those images
// before being taken as good.
test.use({ timezoneId: "Europe/Madrid" });

const form = `/familia/${NORA}/datos/cambiar`;
const request = `/familia/${NORA}/datos/0193f1a0-0000-7000-a000-000000000502`;
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
async function toAddress(page: Page) {
  await press(page, /Domicilio/);
  await heading(page, "¿Quién vive ahí?");
}
async function address(page: Page) {
  await toAddress(page);
  await page.getByLabel("Calle, número y piso").fill("Calle Nueva 8, 3.º C");
  await page.getByLabel("Código postal").fill("28802");
}

shoot("30-ficha", {
  family: "datos-en-revision", at: `/familia/${NORA}`, ready: "Sus datos",
  then: async (page) => { await page.getByText("Se pidió cambiarlo").waitFor(); await page.getByRole("link", { name: "Pedir un cambio" }).scrollIntoViewIfNeeded(); },
});
shoot("30-pedir-cambio", { family: "datos-en-revision", at: form, ready: "¿Qué ha cambiado?" });
shoot("30-sin-nada-en-revision", { family: "familia", at: form, ready: "¿Qué ha cambiado?" });
shoot("30-domicilio", { family: "datos-en-revision", at: form, ready: "¿Qué ha cambiado?", then: async (page) => { await address(page); await page.getByLabel(/Provincia/).fill("Madrid"); } });
shoot("30-cambio-listo", { family: "datos-en-revision", at: form, ready: "¿Qué ha cambiado?", then: async (page) => { await address(page); await press(page, "Usar este domicilio"); await heading(page, "¿Qué ha cambiado?"); } });
shoot("30-telefono-mal", {
  family: "familia", at: form, ready: "¿Qué ha cambiado?",
  then: async (page) => { await page.getByLabel(/Teléfono/).fill("seis cero cero"); await press(page, "Enviar el cambio"); await page.getByText(/^Revisa el teléfono/).waitFor(); },
});
shoot("30-enviado", {
  family: "datos-en-revision", at: form, ready: "¿Qué ha cambiado?",
  then: async (page) => { await address(page); await press(page, "Usar este domicilio"); await press(page, "Enviar el cambio"); await heading(page, "Enviado"); },
});
shoot("30-salir", { family: "familia", at: form, ready: "¿Qué ha cambiado?", then: async (page) => { await page.getByLabel(/Teléfono/).fill("600 000 009"); await press(page, "Cerrar"); await heading(page, "¿Sales sin enviarlo?"); } });
shoot("30-en-revision", { family: "datos-en-revision", at: `/familia/${NORA}/datos/0193f1a0-0000-7000-a000-000000000501`, ready: "El cambio enviado" });
shoot("30-respuesta", { family: "datos-en-parte", at: request, ready: "Aprobado en parte" });
shoot("30-rechazado", { family: "datos-rechazados", at: request, ready: "No aprobado" });
shoot("30-aprobado", { family: "datos-aprobados", at: request, ready: "Aprobado" });
shoot("30-sin-permiso", { family: "salud-solo-ver", as: SERGIO, at: form, ready: "No puedes cambiar estos datos" });
