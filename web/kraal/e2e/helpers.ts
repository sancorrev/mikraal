import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { activityId } from "../lib/fake/activities";
import { DAY_COOKIE } from "../lib/fake/clock";
import { announcementId, noticeId } from "../lib/fake/communication";
import { NEXT_ROUND } from "../lib/fake/rounds";
import { orderFormId } from "../lib/fake/orders";
import { feeId, paymentId, planId } from "../lib/fake/payments";
import { rightsRequestId } from "../lib/fake/rights";
import { PERSONA_COOKIE, SCENARIO_COOKIE, type PersonaId, type Scenario } from "../lib/fake/simulation";
export * from "./pickers";

export const SAMPLES = "/galeria/marco";

interface Screen {
  path: string;
  ready: string | readonly string[];
  /** Who has to be working to see it, if it is not whoever coordinates the group. */
  persona?: PersonaId;
  /** The day it is, for what is told from today: the pictures are always the same. */
  day?: string;
  scenario?: Scenario;
}

/** A Thursday, nine days before the invented outing. */
export const DAY = "2026-11-05";
export const ACTIVITY = { meeting: activityId(1), outing: activityId(3), line: activityId(6), council: activityId(7), cancelled: activityId(9), draft: activityId(11), past: activityId(12) };

/** Twelve days before the first part of the round's fee. */
export const MONEY_DAY = "2026-11-03";
export const PAYMENT = { inReview: paymentId(1), refund: paymentId(6), pending: paymentId(8), paid: paymentId(12) };

/** With the renewal of the next round open. Before, it is only prepared. */
export const RENEWAL_DAY = "2027-06-30";
export const ROUND = NEXT_ROUND;

/** On the board and in the notices of the troop. */
export const ANNOUNCEMENT = { draft: announcementId(1), camp: announcementId(2), scheduled: announcementId(4) };

/** Unai Soto: one part paid by hand and two left. */
export const PAYER = "0193f1a0-0000-7000-8000-0000fd000006";

/** What the families have asked about leaving: Lucía's is the usual one. */
export const RIGHTS = { late: rightsRequestId(1), leaveAndDelete: rightsRequestId(2), onlyDelete: rightsRequestId(3), accepted: rightsRequestId(4) };
export const LEAVING = { lucia: "/censo/0193f1a0-0000-7000-8000-0000000d0060/baja", vega: "/censo/0193f1a0-0000-7000-8000-0000000d0063/baja" };

/** The invented documents: one delivered, one with two published texts, and one to be signed without any. */
export const TYPES = {
  healthCard: "0193f1a0-0000-7000-8000-0000000d0080",
  identity: "0193f1a0-0000-7000-8000-0000000d0081",
  imageRights: "0193f1a0-0000-7000-8000-0000000d0082",
  groupRules: "0193f1a0-0000-7000-8000-0000000d0083",
};

/** Every screen there is, and the text that says it has finished loading: one for each thing it asks for. */
const ALL_SCREENS = {
  inicio: { path: "/", day: DAY, ready: ["Ruta de los molinos", "La más antigua, del lun 14 sept", "24 de 24 · Completa", "Ver quién ha respondido", "Planes por confirmar"] },
  "inicio-seccion": { path: "/", day: DAY, ready: ["Buscar un educando", "Ruta de los molinos"], persona: "section-coordinator" },
  "inicio-vacio": { path: "/", ready: "Aún no hay nada que gestionar", scenario: "no-destinations" },
  inscripciones: { path: "/solicitudes/inscripciones", ready: "Nora Quintana Gil" },
  "lista-de-espera": { path: "/solicitudes/lista-de-espera", ready: "Bruno Vidal Sanz" },
  documentos: { path: "/solicitudes/documentos", ready: "Lucía Herrero" },
  salud: { path: "/solicitudes/salud", ready: "Lucía Herrero" },
  datos: { path: "/solicitudes/datos", ready: "Lucía Herrero" },
  educandos: { path: "/censo", ready: "Lucía Herrero" },
  revisiones: { path: "/censo/revisiones", ready: "Ver quién ha respondido" },
  "pedir-revision": { path: "/censo/revisiones/nueva", ready: "Lo que recibirá la familia" },
  revision: { path: "/censo/revisiones/0193f1a0-0000-7000-8000-0000000eb001", ready: "Sofía Navarro Gil" },
  tutores: { path: "/familias", ready: "Rosa Rey" },
  vinculos: { path: "/solicitudes/vinculos", ready: "Vega Montes Rey" },
  ajustes: { path: "/ajustes", ready: ["Así ven el grupo las familias", "Conectar con Google"] },
  tipos: { path: "/documentos", ready: "Normas del grupo" },
  tipo: { path: `/documentos/${TYPES.imageRights}`, ready: "Versiones anteriores" },
  "tipo-sin-texto": { path: `/documentos/${TYPES.groupRules}`, ready: "Sin texto: no se ve" },
  "tipo-nuevo": { path: "/documentos/nuevo", ready: "Cuánto vale" },
  "tipo-editar": { path: `/documentos/${TYPES.healthCard}/editar`, ready: "Cuánto vale" },
  texto: { path: `/documentos/${TYPES.imageRights}/texto`, ready: "Cómo lo lee la familia" },
  version: { path: `/documentos/${TYPES.imageRights}/versiones/1`, ready: "Cómo lo lee la familia" },
  actividades: { path: "/actividades", day: DAY, ready: "Campamento de Navidad" },
  actividad: { path: `/actividades/${ACTIVITY.outing}`, day: DAY, ready: "Fichas de salud" },
  "actividad-espera": { path: `/actividades/${ACTIVITY.line}`, day: DAY, ready: "Lista de espera" },
  "actividad-reunion": { path: `/actividades/${ACTIVITY.meeting}`, day: DAY, ready: "Está en su calendario. No lleva inscripción." },
  "actividad-monitor": { path: `/actividades/${ACTIVITY.outing}`, day: DAY, ready: "Lo que ven las familias", persona: "scouter" },
  "actividad-nueva": { path: "/actividades/nueva", day: DAY, ready: "Así lo verán las familias" },
  "actividad-editar": { path: `/actividades/${ACTIVITY.outing}/editar`, day: DAY, ready: "Guardar cambios" },
  ronda: { path: `/censo/renovacion/${ROUND}`, day: DAY, ready: "Todavía no lo sabe ninguna familia. Revisa quién cambia de sección y abre la renovación cuando esté bien." },
  "ronda-nueva": { path: "/censo/renovacion/nueva", day: DAY, ready: "Plazas de cada sección" },
  renovacion: { path: `/censo/renovacion/${ROUND}`, day: RENEWAL_DAY, ready: "Renovadas por sección" },
  "renovacion-secretaria": { path: `/censo/renovacion/${ROUND}`, day: RENEWAL_DAY, ready: "2 bajas por tramitar", persona: "secretary" },
  tablon: { path: "/comunicacion", day: DAY, ready: "Recogida de alimentos" },
  anuncio: { path: `/comunicacion/anuncios/${ANNOUNCEMENT.camp}`, day: DAY, ready: "Han confirmado que lo han leído" },
  "anuncio-borrador": { path: `/comunicacion/anuncios/${ANNOUNCEMENT.draft}`, day: DAY, ready: "No está en el tablón" },
  "anuncio-nuevo": { path: "/comunicacion/anuncios/nuevo", day: DAY, ready: "Cómo lo verá la familia" },
  "anuncio-editar": { path: `/comunicacion/anuncios/${ANNOUNCEMENT.camp}/editar`, day: DAY, ready: "Cómo lo verá la familia" },
  avisos: { path: "/comunicacion/avisos", day: DAY, ready: "3 avisos", persona: "section-coordinator" },
  aviso: { path: `/comunicacion/avisos/${noticeId(1)}`, day: DAY, ready: "Cómo ha llegado" },
  "aviso-nuevo": { path: "/comunicacion/avisos/nuevo", day: DAY, ready: "Qué recibe la familia", persona: "section-coordinator" },
  bajas: { path: "/solicitudes/bajas", day: DAY, ready: "Bruno Lara" },
  "baja-pedida": { path: `/solicitudes/bajas/${RIGHTS.leaveAndDelete}`, day: DAY, ready: "Qué ha pasado" },
  "baja-tarde": { path: `/solicitudes/bajas/${RIGHTS.late}`, day: DAY, ready: "Qué ha pasado" },
  "baja-solo-borrar": { path: `/solicitudes/bajas/${RIGHTS.onlyDelete}`, day: DAY, ready: "Qué ha pasado" },
  "baja-respondida": { path: `/solicitudes/bajas/${RIGHTS.accepted}`, day: DAY, ready: "Qué ha pasado" },
  "dar-de-baja": { path: LEAVING.lucia, day: DAY, ready: "Qué se borra y qué se guarda" },
  "dar-de-baja-sin-pedir": { path: LEAVING.vega, day: DAY, ready: "Qué se guarda" },
  pagos: { path: "/pagos", day: MONEY_DAY, ready: ["Nora Molina", "Planes de pago", "Ver las cuotas", "Matrícula"] },
  "pagos-sin-cuenta": { path: "/pagos", day: MONEY_DAY, ready: "Aún no hay pagos", scenario: "no-account" },
  justificantes: { path: `/pagos/justificantes/${PAYMENT.inReview}`, day: MONEY_DAY, ready: ["Búscalo en el banco", "Página 1 de 2"] },
  pago: { path: `/pagos/${PAYMENT.paid}`, day: MONEY_DAY, ready: "Qué ha pasado" },
  devolucion: { path: `/pagos/${PAYMENT.refund}`, day: MONEY_DAY, ready: "Ya está devuelto" },
  cuotas: { path: "/pagos/cuotas", day: MONEY_DAY, ready: "Cuota de ronda" },
  cuota: { path: `/pagos/cuotas/${feeId(1)}`, day: MONEY_DAY, ready: "Cómo se pide" },
  "cuota-nueva": { path: "/pagos/cuotas/nueva", day: MONEY_DAY, ready: "Lo que pagará cada educando" },
  planes: { path: `/pagos/planes/${planId(1)}`, day: MONEY_DAY, ready: "Lo que pagará Teo Blanco" },
  "quien-ha-pagado": { path: "/pagos/quien-ha-pagado", day: MONEY_DAY, ready: ["Todo lo pedido", "Sara Benet"] },
  "quien-ha-pagado-cuota": { path: `/pagos/quien-ha-pagado/${feeId(1)}`, day: MONEY_DAY, ready: ["Sara Benet", "Unai Soto"] },
  "pagos-de-una-persona": { path: `/pagos/quien-ha-pagado/persona/${PAYER}`, day: MONEY_DAY, ready: "Cuota de ronda, plazo 3" },
  pedidos: { path: "/pagos/pedidos", day: MONEY_DAY, ready: ["Uniforme y polar", "Pañoletas nuevas"] },
  pedido: { path: `/pagos/pedidos/${orderFormId(1)}`, day: MONEY_DAY, ready: ["Para encargar", "Lola Vidal"] },
  "pedido-editar": { path: `/pagos/pedidos/${orderFormId(1)}/editar`, day: MONEY_DAY, ready: "Artículos" },
  "ingresos-y-gastos": { path: "/pagos/ingresos-y-gastos", day: MONEY_DAY, ready: "Alquiler del local" },
  cuenta: { path: "/pagos/cuenta", day: MONEY_DAY, ready: "Guardar el descuento" },
  censo: { path: `${SAMPLES}/censo`, ready: "Mario Herrero" },
  solicitudes: { path: `${SAMPLES}/solicitudes`, ready: "Carmen Vega" },
  familias: { path: `${SAMPLES}/familias`, ready: "Aún no hay familias" },
  documento: { path: `${SAMPLES}/documentos`, ready: "Aún no hay versiones" },
  error: { path: `${SAMPLES}/comunicacion`, ready: "No hemos podido cargarlo" },
  "sin-conexion": { path: `${SAMPLES}/actividades`, ready: "Sin conexión" },
  cargando: { path: `${SAMPLES}/pagos`, ready: "Cargando…" },
  "segundo-paso": { path: `${SAMPLES}/ajustes`, ready: "Hay que entrar" },
  galeria: { path: "/galeria", ready: "Lo ya cargado sigue a la vista." },
} as const satisfies Record<string, Screen>;
export type ScreenName = keyof typeof ALL_SCREENS;
export const SCREENS: Readonly<Record<ScreenName, Screen>> = ALL_SCREENS;
export const SCREEN_NAMES = Object.keys(SCREENS) as ScreenName[];

export async function open(page: Page, name: ScreenName) {
  const { path, ready, persona, day, scenario } = SCREENS[name];
  if (day) await setDay(page, day);
  if (persona || scenario) await simulate(page, { persona, scenario });
  await page.goto(path);
  if (name !== "galeria") await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const text of [ready].flat()) await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  // Its rows do not wait for the server: on a phone, the table that came with the page is a list once it is alive.
  if (name === "galeria" && page.viewportSize()!.width < 768) await expect(page.locator('[data-slot="selection-dock"]')).toBeVisible();
  // The bell is the last to know.
  if (name !== "galeria") await expect(page.getByRole("button", { name: /^Pendiente de tu decisión:/ })).toBeVisible();
}

/** The same day for the invented server and for this browser. */
export async function setDay(page: Page, day: string) {
  await page.context().addCookies([{ name: DAY_COOKIE, value: day, domain: "localhost", path: "/" }]);
  await page.clock.setFixedTime(new Date(`${day}T10:00:00Z`));
}

export async function simulate(page: Page, { persona, scenario }: { persona?: PersonaId; scenario?: Scenario }) {
  const cookie = (name: string, value: string) => ({ name, value, domain: "localhost", path: "/" });
  await page.context().addCookies([
    ...(persona ? [cookie(PERSONA_COOKIE, persona)] : []),
    ...(scenario ? [cookie(SCENARIO_COOKIE, scenario)] : []),
  ]);
}

/** On a phone there is a moment for choosing; in the table the boxes are always there. */
export async function startChoosing(page: Page) {
  const start = page.getByRole("button", { name: "Seleccionar", exact: true });
  if (await start.isVisible()) await start.click();
}

/** Then the lines open again. */
export async function stopChoosing(page: Page) {
  const stop = page.getByRole("button", { name: "Dejar de seleccionar" });
  if (await stop.isVisible()) await stop.click();
}

/** Text at 200 %, as the browser's font size does it. */
export const enlargeText = (page: Page) => page.evaluate(() => void (document.documentElement.style.fontSize = "200%"));

export async function expectNoAxeProblems(page: Page) {
  // Half-way through appearing, colours are not the real ones. The loops of the mosaic never finish.
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map((animation) => animation.finished),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

export const expectNoSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

/** Counts what the browser asks the server for, by method and path. */
export function recordRequests(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(`${request.method()} ${new URL(request.url()).pathname}`));
  return (pattern: RegExp) => asked.filter((one) => pattern.test(one)).length;
}

/** One of the people or documents that wait, in the list. */
export const waiting = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(name) });

/** Words that are only in the invented health records: they are looked for where they must never be. */
export const HEALTH_WORDS = /Macadamias|Ronchas|Respirolina|Calmazul|Se marea en autobús|celiaquía|Esguince/;

/** Listens from the start to what the page leaves behind, and says where any of the words has been found. */
export function watchForLeaks(page: Page, words: RegExp) {
  const said: string[] = [];
  page.on("console", (message) => said.push(`console: ${message.text()}`));
  page.on("pageerror", (error) => said.push(`error: ${error.message}`));
  page.on("request", (request) => said.push(`request: ${decodeURIComponent(request.url())}`));
  page.on("framenavigated", (frame) => said.push(`address: ${decodeURIComponent(frame.url())}`));
  return async () => {
    const kept = await page.evaluate(async () => {
      const caches_ = await Promise.all(
        (await caches.keys()).map(async (name) => {
          const cache = await caches.open(name);
          return Promise.all((await cache.keys()).map(async (key) => key.url + (await (await cache.match(key))!.text())));
        }),
      );
      return {
        storage: JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
        databases: JSON.stringify(await indexedDB.databases()),
        caches: caches_.flat().join(),
        cookies: document.cookie,
        title: document.title,
        address: decodeURIComponent(location.href),
        history: JSON.stringify(history.state),
        performance: performance.getEntries().map(({ name }) => decodeURIComponent(name)).join(),
      };
    });
    return [...said, ...Object.entries(kept).map(([where, what]) => `${where}: ${what}`)].filter((one) => words.test(one));
  };
}

/** The names of what a finger presses in less than 48 px. A control may grow without it showing: over its row, or some px around it. */
export const tooSmallForAFinger = (controls: Locator) =>
  controls.evaluateAll((all) =>
    all
      .map((el) => {
        const name = el.getAttribute("aria-label") ?? el.textContent;
        const over = getComputedStyle(el, "::after").position === "absolute" ? (el as HTMLElement).offsetParent! : el;
        const { width, height } = over.getBoundingClientRect();
        const around = getComputedStyle(el, "::before");
        if (around.position !== "absolute" || around.display === "none") return { name, width, height };
        return { name, width: Math.max(width, parseFloat(around.width)), height: Math.max(height, parseFloat(around.height)) };
      })
      .filter(({ width, height }) => height > 0 && (height < 48 || width < 48))
      .map(({ name }) => name),
  );
