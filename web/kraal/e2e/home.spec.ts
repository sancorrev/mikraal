import { expect, test, type Page } from "@playwright/test";
import { open, recordRequests, simulate, waiting } from "./helpers";

const panel = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
/** A figure of the purple block, whole: its name, the number and what is said of it. */
const figure = (page: Page, name: string) => page.locator("main").getByRole("link", { name: new RegExp(`^${name}`) });
const row = (page: Page, name: string) => panel(page, "Solicitudes").getByRole("row").filter({ hasText: name });
const failing = { status: 500, contentType: "application/problem+json", body: '{"status":500,"code":"internal-error"}' };
const summaryWith = (areas: { key: string; count: number }[], unavailable: string[] = []) => ({
  json: {
    areas: areas.map((area) => ({ ...area, inbox: { name: area.key, filter: {} } })),
    unavailable,
    complete: unavailable.length === 0,
    generatedAt: "2026-11-05T10:00:00Z",
  },
});

test("the coordination sees how the group is, with the way to everything", async ({ page }) => {
  await open(page, "inicio");
  await expect(page.getByText("Hola, Marta")).toBeVisible();
  await expect(page.getByText("Así va Brezo 214 en la ronda 2026–27.")).toBeVisible();
  await expect(figure(page, "Solicitudes por decidir")).toContainText("21");
  await expect(figure(page, "Educandos")).toContainText(/65.*En 4 secciones/);
  await expect(row(page, "Inscripciones").getByRole("cell")).toContainText(["Inscripciones", "5", "mié 28 oct"]);
  await expect(panel(page, "Plazas por sección").getByRole("listitem")).toHaveText([
    "Castores9 de 18",
    "Manada21 de 24",
    "Tropa24 de 24 · Completa",
    "Clan11 · Sin tope",
  ]);
  await expect(panel(page, "Revisión de datos")).toContainText(/Hay una revisión abierta hasta el .*: han respondido \d+ de \d+\./);
  await expect(panel(page, "Accesos directos").getByRole("link")).toHaveText([
    "Buscar un educando",
    "Invitar a una familia",
    "Pedir que revisen sus datos",
    "Crear documento",
  ]);
  for (const link of await page.locator("main").getByRole("link").all()) {
    expect((await page.request.get((await link.getAttribute("href"))!)).status()).toBe(200);
  }
});

test("each kind of request opens its own list", async ({ page }) => {
  await open(page, "inicio");
  await panel(page, "Solicitudes").getByRole("link", { name: "Abrir Cambios de salud" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Cambios de salud" })).toBeVisible();
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Inicio" }).click();
  await figure(page, "Educandos").click();
  await expect(page.getByRole("heading", { level: 1, name: "Censo" })).toBeVisible();
});

test("answering something takes it off the home, without loading the page again", async ({ page }) => {
  await open(page, "inicio");
  await expect(row(page, "Peticiones de vínculo").getByRole("cell").nth(1)).toHaveText(/2$/);
  await panel(page, "Solicitudes").getByRole("link", { name: "Abrir Peticiones de vínculo" }).click();
  await waiting(page, "Vega Montes Rey").click();
  await page.getByRole("button", { name: "Descartar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Descartar petición" }).click();
  await expect(page.getByText("Petición de Vega Montes Rey atendida.")).toBeVisible();
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Inicio" }).click();
  await expect(row(page, "Peticiones de vínculo").getByRole("cell").nth(1)).toHaveText(/1$/);
  await expect(figure(page, "Solicitudes por decidir")).toContainText("20");
});

test("what comes next, with what each one needs, and the way to it", async ({ page }) => {
  await open(page, "inicio");
  const next = panel(page, "Próximas actividades");
  await expect(next.getByRole("listitem")).toContainText([
    /Acampada de otoño.*Manada y Tropa, 28 de 40 plazas.*6 firmas por llegar/,
    /Visita al planetario.*2 firmas por llegar/,
    /Ruta de los molinos.*19 de 20 plazas, 3 en espera.*Plaza por ofrecer/,
    /Fiesta de invierno.*Todo el grupo, van 26.*Todo firmado/,
  ]);
  await next.getByRole("link", { name: "Ruta de los molinos" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Ruta de los molinos" })).toBeVisible();
});

test("with no activity that takes sign-ups it says so, and if they fail the rest stays", async ({ page }) => {
  await page.route(/kraal\/activities\?/, (route) => route.fulfill({ json: { activities: [], managesFor: { allSections: true, sections: [] } } }));
  await page.goto("/");
  await expect(panel(page, "Próximas actividades")).toContainText("Ninguna con inscripción por ahora.");
  await page.unroute(/kraal\/activities\?/);
  await page.route(/kraal\/activities\?/, (route) => route.fulfill(failing));
  await page.reload();
  await expect(panel(page, "Próximas actividades").getByRole("alert")).toBeVisible();
  await expect(row(page, "Inscripciones")).toBeVisible();
});

test("only numbers are asked for: no list with anybody's name", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "inicio");
  expect(count(/kraal\/(members|enrollments|change-requests|health|data-change-requests|link-requests)/)).toBe(0);
  for (const asked of [/kraal\/activities$/, /kraal\/summary/, /kraal\/settings/, /kraal\/update-periods/]) expect(count(asked)).toBe(1);
});

test("the coordination of a section sees what it decides, and nothing else is asked for", async ({ page }) => {
  const count = recordRequests(page);
  await open(page, "inicio-seccion");
  await expect(panel(page, "Solicitudes").getByRole("row")).toHaveText([/^Tipo/, /^Inscripciones/, /^Lista de espera/, /^Documentos/, /^Cambios de salud/]);
  await expect(figure(page, "Educandos")).toHaveCount(0);
  await expect(panel(page, "Plazas por sección")).toHaveCount(0);
  await expect(panel(page, "Revisión de datos")).toHaveCount(0);
  await expect(panel(page, "Accesos directos").getByRole("link")).toHaveText(["Buscar un educando"]);
  expect(count(/kraal\/(settings|update-periods)/)).toBe(0);
});

test("the secretary sees the review of the data, but not the places, which are not theirs", async ({ page }) => {
  await simulate(page, { persona: "secretary" });
  const count = recordRequests(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Ver quién ha respondido" })).toBeVisible();
  await expect(panel(page, "Plazas por sección")).toHaveCount(0);
  await expect(row(page, "Inscripciones")).toHaveCount(0);
  expect(count(/kraal\/settings/)).toBe(0);
});

test("whoever answers nothing goes straight to their first destination, with no home in the menu", async ({ page }) => {
  await simulate(page, { persona: "scouter" });
  await page.goto("/");
  await expect(page).toHaveURL(/\/censo$/);
  const links = page.getByRole("navigation", { name: "Principal" }).getByRole("link");
  await expect(links).toHaveText(["Censo", "Documentos", "Comunicación", "Actividades"]);
});

test("with nothing left to answer it says so", async ({ page }) => {
  await page.route("**/v1/kraal/summary", (route) => route.fulfill(summaryWith([{ key: "documents", count: 0 }])));
  await page.goto("/");
  await expect(figure(page, "Solicitudes por decidir")).toContainText(/0.*Todo respondido/);
});

test("what could not be counted is never a zero, nor «all answered»", async ({ page }) => {
  await page.route("**/v1/kraal/summary", (route) => route.fulfill(summaryWith([{ key: "documents", count: 0 }], ["health"])));
  await page.goto("/");
  await expect(row(page, "Cambios de salud")).toContainText("No se ha podido contar");
  const waiting = figure(page, "Solicitudes por decidir");
  await expect(waiting).toContainText("Puede faltar algo.");
  await expect(waiting).not.toContainText(/0|Todo respondido/);
});

test("if one part fails the rest stays, and asking again fixes it", async ({ page }) => {
  await page.route("**/v1/kraal/settings", (route) => route.fulfill(failing));
  await page.goto("/");
  const places = panel(page, "Plazas por sección");
  await expect(places.getByRole("alert")).toBeVisible();
  await expect(figure(page, "Educandos")).toContainText("–");
  await expect(row(page, "Inscripciones")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver quién ha respondido" })).toBeVisible();
  await page.unroute("**/v1/kraal/settings");
  await places.getByRole("button", { name: "Intentarlo otra vez" }).click();
  await expect(places).toContainText("21 de 24");
  await expect(figure(page, "Educandos")).toContainText("65");
});
