import { expect, test, type Page } from "@playwright/test";
import { IRENE, MARTA, openAs, PABLO } from "./helpers";

// Package 09 in the kraal web, against the real backend: what waits for each position, only with numbers.

const panel = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const figure = (page: Page, name: string) => page.locator("main").getByRole("link", { name: new RegExp(`^${name}`) });
const kinds = (page: Page) => panel(page, "Solicitudes").getByRole("row").getByRole("cell", { name: /^\D+$/ });
/** The number of every row, added up. */
const waitingIn = async (page: Page) =>
  (await panel(page, "Solicitudes").locator("tbody tr td:nth-child(2)").allInnerTexts()).reduce((sum, text) => sum + Number(/\d+$/.exec(text)?.[0]), 0);

test("the coordination of the group starts at the home, and its figures are those of its lists", async ({ page }) => {
  await openAs(page, MARTA);
  await expect(page).toHaveURL("http://localhost:3001/");
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
  await expect(page.getByText("Hola, Marta")).toBeVisible();
  await expect(kinds(page).first()).toBeVisible();
  await expect(figure(page, "Solicitudes por decidir")).toContainText(String(await waitingIn(page)));

  const places = panel(page, "Plazas por sección").getByRole("listitem");
  await expect(places.first()).toBeVisible();
  const taken = (await places.allInnerTexts()).map((text) => Number(/\n?(\d+)( de | ·)/.exec(text)?.[1]));
  await expect(figure(page, "Educandos")).toContainText(String(taken.reduce((sum, one) => sum + one, 0)));
  await expect(panel(page, "Revisión de datos")).toContainText(/Hay una revisión abierta|No hay ninguna abierta/);
});

test("each position is given only what is theirs", async ({ page, browser }) => {
  const refused: string[] = [];
  page.on("response", (response) => response.status() === 403 && refused.push(response.url()));
  await openAs(page, IRENE);
  await expect(panel(page, "Solicitudes").getByRole("link", { name: "Abrir Inscripciones" })).toBeVisible();
  await expect(panel(page, "Plazas por sección")).toHaveCount(0);
  await expect(panel(page, "Revisión de datos")).toHaveCount(0);
  expect(refused).toEqual([]);

  const elsewhere = await (await browser.newContext()).newPage();
  elsewhere.on("response", (response) => response.status() === 403 && refused.push(response.url()));
  await openAs(elsewhere, PABLO);
  await expect(panel(elsewhere, "Revisión de datos")).toContainText(/Hay una revisión abierta|No hay ninguna abierta/);
  await expect(panel(elsewhere, "Plazas por sección")).toHaveCount(0);
  await expect(panel(elsewhere, "Accesos directos").getByRole("link", { name: "Invitar a una familia" })).toBeVisible();
  expect(refused).toEqual([]);
  await elsewhere.context().close();
});
