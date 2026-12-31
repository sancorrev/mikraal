import { expect, test, type Page } from "@playwright/test";
import { activityAt, CHRISTMAS, MARIO, meanwhile, NORA, OUTING, PLANETARIUM, ROUTE, SALE, SOFIA_PRIETO, TROOP_MEETING } from "./inside-helpers";
import { heading, shoot, type Shown } from "./shown";

// 35 to 38 of docs/diseno/app/propuestas. The people and what they write are invented.

// The phone is where the group is: elsewhere, each time says that it is the group's.
test.use({ timezoneId: "Europe/Madrid" });

/** The day of the proposals, only for the browser. */
const on = "2026-11-05T19:30:00+01:00";
const bottom = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
const press = (name: string | RegExp, then: string | RegExp) => async (page: Page) => {
  await page.getByRole("button", { name }).click();
  await heading(page, then);
};
const mark = (...names: string[]) => async (page: Page) => {
  for (const name of names) await page.getByRole("checkbox", { name, exact: true }).click();
};
const both = async (page: Page, then: string | RegExp) => {
  await mark("Nora", "Mario")(page);
  await press("Firmar por Nora y Mario", then)(page);
};
/** One place is left while the text is read. */
const oneLeft = async (page: Page) => {
  await meanwhile(page, { id: OUTING, free: 1 });
  await both(page, "Solo queda 1 plaza");
};
const calendar = (name: string, at: string, more: Partial<Shown> = {}) => shoot(name, { family: "actividades", at, ready: "Calendario", on, ...more });
const activity = (name: string, id: string, more: Partial<Shown> = {}) => shoot(name, { family: "actividades", at: activityAt(id), ready: "Acampada de otoño", on, ...more });

calendar("35-inicio", "/inicio", { ready: "Lo próximo" });
calendar("35-inicio-abajo", "/inicio", { ready: "Lo próximo", then: bottom });
calendar("35-calendario", "/calendario", { ready: "Noviembre" });
calendar("35-calendario-abajo", "/calendario", { ready: "Diciembre", then: bottom });
calendar("35-mes", "/calendario/mes?dia=2026-11-14", { ready: "Sábado 14" });
calendar("35-vacio", "/calendario", { family: "actividades-de-uno", then: (page) => page.getByRole("radio", { name: "Mario" }).click().then(() => heading(page, "Nada de Mario por ahora")) });

activity("36-actividad", OUTING);
activity("36-actividad-abajo", OUTING, { then: bottom });
activity("36-con-plaza", OUTING, { family: "actividades-con-plaza" });
activity("36-los-dos", OUTING, { family: "actividades-los-dos" });
activity("36-completa", ROUTE, { family: "actividades-completa", ready: "Ruta de los molinos" });
activity("36-en-espera", ROUTE, { family: "actividades-en-espera", ready: "Ruta de los molinos" });
activity("36-sin-derecho", OUTING, { family: "actividades-sin-permiso" });
activity("36-cerrada", OUTING, { family: "actividades-cerradas", on: "2026-11-11T19:30:00+01:00" });
activity("36-reunion", TROOP_MEETING, { ready: "Reunión de Tropa" });
activity("36-cancelada", SALE, { ready: "Rastrillo solidario" });
activity("36-titular", OUTING, { family: "actividades-titular", as: SOFIA_PRIETO });

/** The last day to pay comes with the payment, after the sign-up. */
const untilWhen = (page: Page) => expect(page.getByText(/Tienes hasta el/)).toBeVisible();

const signUp = activityAt(OUTING, "/inscribir");
activity("37-inscribir", OUTING, { at: signUp, ready: "¿Quién va?" });
activity("37-inscribir-elegidos", OUTING, { at: signUp, ready: "¿Quién va?", then: async (page) => { await mark("Nora", "Mario")(page); await bottom(page); } });
activity("37-inscribir-resto", OUTING, { at: signUp, ready: "Inscribir a Mario", family: "actividades-con-plaza" });
activity("37-hecho", OUTING, { at: signUp, ready: "¿Quién va?", then: async (page) => { await both(page, "Ya tienen plaza"); await untilWhen(page); } });
activity("37-agotadas", OUTING, { at: signUp, ready: "¿Quién va?", then: oneLeft });
activity("37-hecho-uno", OUTING, { at: signUp, ready: "¿Quién va?", then: async (page) => { await oneLeft(page); await press(/^Va Nora/, "Ya tiene plaza")(page); await untilWhen(page); } });
activity("37-esperar", OUTING, { at: signUp, ready: "¿Quién espera?", family: "actividades-los-dos-esperan", then: mark("Nora") });
activity("37-en-espera", ROUTE, { ready: "Ruta de los molinos", family: "actividades-completa", then: press("Apuntar a la lista de espera", "En lista de espera") });
activity("37-plaza", ROUTE, { at: activityAt(ROUTE, "/firmar"), ready: "Hay una plaza para Nora" });
activity("37-plaza-abajo", ROUTE, { at: activityAt(ROUTE, "/firmar"), ready: "Hay una plaza para Nora", then: bottom });
activity("37-hecho-plaza", ROUTE, { at: activityAt(ROUTE, "/firmar"), ready: "Hay una plaza para Nora", then: press("Firmar y aceptar la plaza", "Ya tiene plaza") });
activity("37-en-el-momento", PLANETARIUM, { at: activityAt(PLANETARIUM, "/firmar"), ready: "Falta tu firma para Mario" });
activity("37-hecho-kraal", PLANETARIUM, { at: activityAt(PLANETARIUM, "/firmar"), ready: "Falta tu firma para Mario", then: press("Firmar y autorizar", "Ya puede ir") });
activity("37-otra-vez", CHRISTMAS, { at: activityAt(CHRISTMAS, "/firmar"), ready: "Ha cambiado. Firma otra vez" });
activity("37-hecho-otra-vez", CHRISTMAS, { at: activityAt(CHRISTMAS, "/firmar"), ready: "Ha cambiado. Firma otra vez", then: press("Firmar por Nora y Mario", "Firmado otra vez") });
activity("37-cancelar", OUTING, { at: activityAt(OUTING, `/cancelar/${MARIO}`), ready: "¿Mario ya no va?", family: "actividades-los-dos" });
activity("37-no-la-queremos", ROUTE, { at: activityAt(ROUTE, `/cancelar/${NORA}`), ready: "¿Nora no va?" });
activity("37-titular-con-hijos", OUTING, { at: signUp, ready: "Apuntarme", family: "actividades-titular-con-hijos" });

calendar("38-enlace", "/calendario/enlace", { ready: "Tenlo en tu calendario" });
calendar("38-listo", "/calendario/enlace", { ready: "Tenlo en tu calendario", then: press("Crear mi enlace", "Tu enlace") });
calendar("38-activo", "/calendario/enlace", {
  ready: "Tenlo en tu calendario",
  then: async (page) => {
    await press("Crear mi enlace", "Tu enlace")(page);
    await page.reload();
    await page.getByText(/^Tienes un enlace activo/).waitFor();
  },
});
