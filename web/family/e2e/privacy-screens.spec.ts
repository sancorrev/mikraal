import { expect, type Page } from "@playwright/test";
import { leaveAt, NORA, PRIVACY, REQUEST, SOFIA_PRIETO } from "./inside-helpers";
import { heading, shoot, type Shown } from "./shown";

/** 43 to 48: the family's data, leaving the group and deleting the account. */
const on = "2026-11-05T19:30:00+01:00";
const answered = "2026-11-13T19:30:00+01:00";
const email = "carla.molina@example.com";
const at = (place: string) => `${PRIVACY}${place}`;
const shows = (name: string, place: string, ready: string, more: Partial<Shown> = {}) => shoot(name, { family: "privacidad", at: at(place), ready, on, ...more });
const pick = (name: RegExp) => (page: Page) => page.getByRole("radio", { name }).click();

shows("43-privacidad", "", "Tus datos y privacidad");
shows("43-con-peticion", "", "Tus datos y privacidad", { family: "privacidad-peticion", then: async (page) => { await page.getByText("Has pedido la baja de Nora").waitFor(); } });
shows("43-de-quien", "/de-quien/dato", "¿De quién quieres corregir un dato?", { then: async (page) => { await page.getByRole("link", { name: /Mario/ }).waitFor(); } });

const copy = (name: string, more: Partial<Shown> = {}) => shows(name, "/copia", "Qué lleva", more);
copy("44-copia");
copy("44-preparando", { family: "privacidad-copia-preparando" });
copy("44-lista", { family: "privacidad-copia-lista" });
copy("44-incompleta", { family: "privacidad-copia-incompleta" });
copy("44-caducada", { family: "privacidad-copia-caducada" });
copy("44-error", { family: "privacidad-copia-error" });

shows("45-cuanto-tiempo", "/cuanto-tiempo", "Cuánto tiempo se guarda cada cosa", { then: async (page) => { await page.getByText(/^BORRADOR/).waitFor(); } });
shows("45-texto-legal", "/textos/privacidad", "Política de privacidad");

const leave = (name: string, more: Partial<Shown> = {}) => shoot(name, { family: "privacidad", at: leaveAt(NORA), ready: "¿Qué quieres pedir?", on, ...more });
shows("46-quien", "/baja", "¿Quién se da de baja?", { family: "privacidad-sin-permiso", then: async (page) => { await page.getByText(/^Solo lo puede pedir/).waitFor(); } });
leave("46-que");
leave("46-baja", { then: pick(/^Darse de baja\s*Nora/) });
leave("46-borrado", { then: pick(/borrar los datos/) });
leave("46-titular", { family: "titular", as: SOFIA_PRIETO, at: at("/baja"), then: pick(/^Darse de baja\s*Dejas/) });
leave("46-ya-fuera", { family: "privacidad-terminada", ready: "Pedir que borren los datos de Nora" });
leave("46-enviada", {
  then: async (page) => {
    await pick(/^Darse de baja\s*Nora/)(page);
    await page.getByRole("button", { name: "Pedir la baja de Nora" }).click();
    await heading(page, "Petición enviada");
  },
});

const asked = (name: string, family: Shown["family"], ready: string, day = on) => shows(name, `/peticion/${REQUEST}`, ready, { family, on: day });
asked("47-esperando", "privacidad-peticion", "Baja de Nora");
asked("47-de-otro", "privacidad-peticion-otro", "Baja de Mario");
asked("47-aceptada", "privacidad-aceptada", "Baja y borrado de los datos de Nora", answered);
asked("47-no-aceptada", "privacidad-rechazada", "Baja de Nora", answered);
asked("47-terminada", "privacidad-terminada", "Baja de Nora");

const remove = (name: string, more: Partial<Shown> = {}) =>
  shows(name, "/eliminar", "Eliminar tu cuenta", { ...more, then: async (page) => { await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible(); } });
remove("48-eliminar");
remove("48-unico-tutor", { family: "privacidad-unico-tutor" });
shoot("48-dos-grupos", {
  family: "varios-grupos", at: "/inicio", ready: "¿Qué grupo abrimos?", on,
  then: async (page) => {
    await page.getByRole("button", { name: /Brezo 214/ }).click();
    await heading(page, "Lo próximo").catch(() => undefined);
    await page.goto(at("/eliminar"));
    await heading(page, /^Afecta a tus/);
  },
});
shows("48-confirmar", "/eliminar/confirmar", "¿Eliminamos tu cuenta?", { email });
shoot("48-eliminada", { family: "privacidad", at: "/cuenta-eliminada", ready: "Tu cuenta ya no existe" });
