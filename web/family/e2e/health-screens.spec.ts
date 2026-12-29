import { test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { healthPlace, MARIO, NORA, SOFIA_PRIETO } from "./inside-helpers";
import { heading, shoot } from "./shown";

// 27 to 29 of docs/diseno/app/propuestas at 390 and 360 and with text at 200 %. They are compared side by side with those
// images before being taken as good.

test.use({ timezoneId: "Europe/Madrid" });

const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const answer = (page: Page, question: string | RegExp, value: "Sí" | "No") => page.getByRole("radiogroup", { name: question }).getByRole("radio", { name: value }).click();
const fill = `${healthPlace(NORA)}/rellenar`;

async function change(page: Page, row: RegExp) {
  await page.getByRole("checkbox", { name: row }).click();
  await press(page, "Cambiar 1 cosa");
}
async function doseChanged(page: Page) {
  await change(page, /Medicación/);
  await page.getByLabel(/Dosis/).fill("2 pastillas");
}
async function toContacts(page: Page) {
  for (let i = 0; i < 6; i++) {
    await press(page, "Dejar sin contestar");
    // The next question has taken its place.
    await heading(page, [/medicación/, /dieta/, /enfermedad/, /algo más/, /nadar/, /llamamos/][i]!);
  }
}

shoot("27-salud", { family: "salud-rellenada", at: healthPlace(NORA), ready: "A quién llamar" });
shoot("27-salud-nunca", { family: "familia", at: healthPlace(NORA), ready: "Todo sin contestar" });
shoot("27-salud-en-revision", { family: "salud-en-revision", at: healthPlace(NORA), ready: "Lo aprobado" });
shoot("27-salud-primera-en-revision", { family: "salud-en-revision", at: healthPlace(MARIO), ready: "Hay un cambio sin revisar" });
shoot("27-salud-cambio", { family: "salud-en-revision", at: `${healthPlace(NORA)}/cambio`, ready: "El cambio enviado" });
shoot("27-salud-ajustada", { family: "salud-ajustada", at: healthPlace(NORA), ready: /El grupo ha cambiado/ });
shoot("27-salud-rechazada", { family: "salud-rechazada", at: healthPlace(NORA), ready: "El grupo no ha aprobado el cambio" });
shoot("27-salud-primera-rechazada", { family: "salud-rechazada", at: healthPlace(MARIO), ready: "El grupo no ha aprobado el cambio" });
shoot("27-salud-ilegible", { family: "salud-ilegible", at: healthPlace(NORA), ready: "Todo sin contestar" });
shoot("27-salud-solo-ver", { family: "salud-solo-ver", as: SERGIO, at: healthPlace(NORA), ready: "Puedes verla, no cambiarla", then: async (page) => void (await page.getByText("Puede hacerlo").waitFor()) });
shoot("27-salud-sin-derecho", { family: "salud-solo-ver", as: SERGIO, at: healthPlace(MARIO), ready: "No puedes ver esta ficha" });
shoot("27-salud-titular", { family: "titular", as: SOFIA_PRIETO, at: "/familia/yo/salud", ready: "Tu ficha de salud" });

shoot("28-pregunta", { family: "familia", at: fill, ready: "¿Nora tiene alergias?" });
shoot("28-no", { family: "familia", at: fill, ready: "¿Nora tiene alergias?", then: (page) => answer(page, "¿Nora tiene alergias?", "No") });
shoot("28-detalle", {
  family: "familia", at: fill, ready: "¿Nora tiene alergias?",
  then: async (page) => {
    await answer(page, "¿Nora tiene alergias?", "Sí");
    await page.getByLabel("A qué").fill("Frutos secos");
    await page.getByLabel(/Qué le pasa/).fill("Se le hinchan los labios");
    await page.getByLabel(/Qué hacer/).fill("Avisar a casa enseguida y llamar al 112 si le cuesta respirar");
    await page.getByLabel(/Qué hacer/).blur();
  },
});
shoot("28-medicacion", {
  family: "familia", at: fill, ready: "¿Nora tiene alergias?",
  then: async (page) => {
    await press(page, "Dejar sin contestar");
    await answer(page, "¿Nora toma medicación?", "Sí");
    await page.getByLabel("Nombre").fill("Antihistamínico");
    await page.getByLabel(/Dosis/).fill("1 pastilla");
    await page.getByLabel(/Pauta/).fill("Solo si tiene una reacción");
    await page.getByLabel(/Pauta/).blur();
  },
});
shoot("28-dieta", {
  family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?", then: async (page) => { await change(page, /Dieta/); await heading(page, "¿Nora sigue alguna dieta?"); },
});
shoot("28-contactos", {
  family: "familia", at: fill, ready: "¿Nora tiene alergias?",
  then: async (page) => {
    await toContacts(page);
    await page.getByLabel("Teléfono").first().fill("600 000 000");
    await page.getByLabel("Teléfono").last().fill("600 000 001");
    await page.getByLabel("Teléfono").last().blur();
  },
});
shoot("28-contacto-nuevo", { family: "familia", at: fill, ready: "¿Nora tiene alergias?", then: async (page) => { await toContacts(page); await press(page, "Añadir a otra persona"); } });
shoot("28b-elegir", { family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?", then: (page) => page.getByRole("checkbox", { name: /Medicación/ }).click() });
shoot("28b-paso", { family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?", then: async (page) => { await doseChanged(page); await page.getByLabel(/Dosis/).focus(); } });
shoot("28-resumen", { family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?", then: async (page) => { await doseChanged(page); await press(page, "Seguir"); await heading(page, "Tu firma"); } });
shoot("28-enviado", {
  family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?",
  then: async (page) => { await doseChanged(page); await press(page, "Seguir"); await press(page, "Firmar y enviar"); await heading(page, "Enviado"); },
});
shoot("28-error", {
  family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?",
  then: async (page) => {
    await page.route("**/health/change-requests", (route) => route.abort("connectionreset"));
    await doseChanged(page);
    await press(page, "Seguir");
    await press(page, "Firmar y enviar");
    await heading(page, "Falta por enviar");
  },
});
shoot("28-salir", { family: "salud-rellenada", at: fill, ready: "¿Qué ha cambiado?", then: async (page) => { await doseChanged(page); await press(page, "Volver"); await press(page, "Cerrar"); await heading(page, "¿Sales sin enviarlo?"); } });

shoot("29-quien-la-ve", { family: "salud-rellenada", at: `${healthPlace(NORA)}/quien-la-ve`, ready: "Quién la ha abierto" });
shoot("29-quien-la-ve-nadie", { family: "familia", at: `${healthPlace(NORA)}/quien-la-ve`, ready: "Quién la ha abierto" });
