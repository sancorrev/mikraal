import { expect, test, type Page } from "@playwright/test";
import { areaPicker, chooseFilter, DAY, expectNoAxeProblems, LEAVING, open, recordRequests, RIGHTS, setDay, simulate } from "./helpers";

// Package 14 on the kraal's web: what the families ask about leaving and about their data. All invented.

const BAJAS = "/solicitudes/bajas";
const dialog = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const inTray = (page: Page, name: string) => page.getByRole("navigation", { name: "Peticiones de baja y de borrado" }).getByRole("button", { name: new RegExp(name) });

test.beforeEach(({ page }) => setDay(page, DAY));

test("the most urgent first, and only what presses is marked", async ({ page }) => {
  await open(page, "bajas");
  await expect(inTray(page, "Iker Prieto")).toContainText("Fuera de plazo");
  await expect(inTray(page, "Lucía Herrero")).toContainText("Quedan 4 días");
  await expect(inTray(page, "Bruno Lara")).not.toContainText("Quedan");
  await expect(areaPicker(page)).toContainText("3");
  await inTray(page, "Iker Prieto").click();
  await expect(page.getByText(/El plazo de un mes acabó el mar 3 nov/)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(RIGHTS.late));
});

test("the answered ones say how they ended, and nothing can be done about them", async ({ page }) => {
  await open(page, "bajas");
  await chooseFilter(page, "Estado", "Respondidas");
  await expect(inTray(page, "Leo Castillo")).toContainText("Aceptada");
  await inTray(page, "Leo Castillo").click();
  await expect(page.getByText("Su último día es el domingo 15 de noviembre.")).toBeVisible();
  await expect(page.getByText("Los datos se empiezan a borrar el martes 17 de noviembre.")).toBeVisible();
  await expect(button(page, "Rechazar")).toHaveCount(0);
  await inTray(page, "Vega Montes Rey").click();
  await expect(page.getByText("«Lo hemos hablado: Vega se queda hasta Navidad.»")).toBeVisible();
});

test("handling what the family asked: the last day changes what it closes, and it is sent once", async ({ page }) => {
  const asked = recordRequests(page);
  await page.goto(`${BAJAS}/${RIGHTS.leaveAndDelete}`);
  await expect(page.getByText(/también responde por Lucía y no lo ha pedido/)).toBeVisible();
  await page.getByRole("link", { name: "Tramitar la baja" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dar de baja a Lucía Herrero" })).toBeVisible();
  await expect(page.getByText("1 inscripción")).toBeVisible();

  const day = page.getByLabel("Último día en el grupo");
  const send = button(page, "Dar de baja y borrar los datos");
  await day.fill("");
  await send.click();
  await expect(day).toBeFocused();
  await expect(page.getByText("Escribe el último día en el grupo.")).toBeVisible();
  await day.fill("2027-09-01");
  await send.click();
  await expect(page.getByText("No puede ser después del 31 ago 2027.")).toBeVisible();
  expect(asked(/POST/)).toBe(0);

  await day.fill("2027-01-15");
  await expect(page.getByText("1 inscripción")).toHaveCount(0);
  await day.fill("2026-11-15");
  await send.click();
  await expect(dialog(page)).toContainText("Desde el martes 17 de noviembre se borran");
  await expectNoAxeProblems(page);
  await button(page, "Dar de baja y borrar").dblclick();
  await expect(page.getByText(/Baja tramitada\. Su último día es el domingo 15 de noviembre/)).toBeVisible();
  await expect(send).toHaveCount(0);
  expect(asked(/POST .*rights-requests.*accept/)).toBe(1);
  expect(asked(/POST .*withdrawal/)).toBe(0);
  await expectNoAxeProblems(page);

  await page.goto(BAJAS);
  await expect(inTray(page, "Bruno Lara")).toBeVisible();
  await expect(inTray(page, "Lucía Herrero")).toHaveCount(0);
});

test("from the record, without having been asked, it never deletes", async ({ page }) => {
  const asked = recordRequests(page);
  await page.goto(LEAVING.vega.replace("/baja", ""));
  await page.getByRole("link", { name: "Dar de baja" }).click();
  await expect(page.getByText("Sin petición de la familia")).toBeVisible();
  await expect(page.getByText("Se borran")).toHaveCount(0);
  await button(page, "Dar de baja a Vega").click();
  await expect(dialog(page)).toContainText("tendrá que inscribirse otra vez");
  await button(page, "Dar de baja").click();
  await expect(page.getByText(/Baja tramitada/)).toBeVisible();
  expect(asked(/POST .*members\/.*withdrawal/)).toBe(1);
  await page.reload();
  await expect(page.getByText(/Ya tiene la baja tramitada/)).toBeVisible();
  await expect(button(page, "Dar de baja a Vega")).toHaveCount(0);
});

test("whoever had already left: deleting asks first and says it cannot be undone", async ({ page }) => {
  await page.goto(`${BAJAS}/${RIGHTS.onlyDelete}`);
  await expect(page.getByText(/Ya no está en el grupo desde el mar 30 jun/)).toBeVisible();
  await button(page, "Borrar los datos").click();
  await expect(dialog(page)).toContainText("no se puede deshacer");
  await dialog(page).getByRole("button", { name: "Borrar los datos" }).click();
  await expect(page.getByText("Aceptada. Los datos de Bruno se empiezan a borrar mañana.")).toBeVisible();
  await expect(inTray(page, "Bruno Lara")).toHaveCount(0);
});

test("rejecting needs a reason, which the family reads", async ({ page }) => {
  await page.goto(`${BAJAS}/${RIGHTS.late}`);
  await button(page, "Rechazar").click();
  await button(page, "Rechazar petición").click();
  await expect(dialog(page).getByText("Escribe el motivo.")).toBeVisible();
  await dialog(page).getByRole("textbox").fill("Lo hemos hablado: se queda hasta junio.");
  await button(page, "Rechazar petición").click();
  await expect(page.getByText("Petición rechazada. La familia lo lee en la app.")).toBeVisible();
});

test("the family takes it back while it was being handled", async ({ page }) => {
  await simulate(page, { scenario: "overtaken" });
  await page.goto(LEAVING.lucia);
  await button(page, "Dar de baja y borrar los datos").click();
  await button(page, "Dar de baja y borrar").click();
  await expect(dialog(page)).toContainText("Esta petición ya está respondida o retirada.");
});

test("whoever does not manage families neither sees it nor is offered it", async ({ page }) => {
  await simulate(page, { persona: "section-coordinator" });
  await page.goto(LEAVING.lucia.replace("/baja", ""));
  await expect(page.getByRole("heading", { level: 1, name: "Lucía Herrero" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dar de baja" })).toHaveCount(0);
  await page.goto(LEAVING.lucia);
  await expect(button(page, "Dar de baja a Lucía")).toHaveCount(0);
});

test("on a phone the number stays next to the name of the area", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "bajas");
  const [name, count] = await areaPicker(page).evaluate((picker) => {
    const boxes = [...picker.querySelectorAll("span")].filter((one) => one.children.length === 0 && one.textContent?.trim());
    return boxes.slice(-2).map((one) => one.getClientRects()[one.getClientRects().length - 1]!.bottom);
  });
  expect(Math.abs(name! - count!)).toBeLessThan(4);
});
