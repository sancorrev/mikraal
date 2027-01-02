import { expect, test, type Page } from "@playwright/test";
import { chooseFilter, expectNoAxeProblems, open, recordRequests, RENEWAL_DAY, ROUND, setDay, simulate, startChoosing } from "./helpers";

// Package 10: preparing the next round, opening its renewal and following it. Who decides it is the group's coordination.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const press = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true }).click();
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).click();
const follow = (page: Page, name: string) => main(page).getByRole("link", { name, exact: true }).click();
const title = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();

test.describe("before the families know", () => {
  test("from the roster: who changes section, and keeping somebody where they are", async ({ page }) => {
    await open(page, "educandos");
    await expect(main(page)).toContainText("La ronda 2027–28 está preparada");
    await follow(page, "Revisar la ronda");
    await title(page, "Ronda 2027–28");
    await expect(main(page)).toContainText("Todavía no lo sabe ninguna familia.");
    await expect(row(page, "Mario Herrero Campos")).toContainText(/12\s*Manada\s*Tropa\s*Cambia de sección/);
    await expect(row(page, "Daniel Roca Sanz")).toContainText("Supera la edad de Clan");
    await expect(row(page, "Lucía Herrero")).toHaveCount(0);
    await expect(main(page)).toContainText("2 más que sus plazas");
    await startChoosing(page);
    await page.getByRole("checkbox", { name: /Mario Herrero Campos/ }).click();
    await page.getByRole("checkbox", { name: /Irene Ortega Pardo/ }).click();
    await page.getByRole("button", { name: "Que se queden este año" }).click();
    await expect(row(page, "Mario Herrero Campos")).toContainText("Se queda este año");
    await expect(main(page)).not.toContainText("más que sus plazas");
    await page.getByRole("checkbox", { name: /Hugo Navarro Gil/ }).click();
    await page.getByRole("button", { name: "Que pasen de sección" }).click();
    await expect(row(page, "Hugo Navarro Gil")).toContainText("Cambia de sección");
    await expect(main(page)).toContainText("1 más que sus plazas");
    await expectNoAxeProblems(page);
  });

  test("opening it says whom it reaches and what goes over its places", async ({ page }) => {
    await open(page, "ronda");
    await page.getByRole("button", { name: "Abrir renovación" }).click();
    await expect(dialog(page)).toContainText(/Avisaremos a \d+ familias para que renueven, como tarde, el 15 jul 2027/);
    await expect(dialog(page)).toContainText("Tropa tendría 7 educandos y 5 plazas");
    await expect(dialog(page)).toContainText("Daniel Roca Sanz no entra en la renovación");
    await expectNoAxeProblems(page);
    await confirm(page, "Abrir con Tropa por encima");
    await title(page, "Renovación 2027–28");
    await expect(main(page)).toContainText(/0 de 15\s*han renovado/);
  });

  test("its dates: what is missing, and the places that are left without a cap", async ({ page }) => {
    await open(page, "ronda");
    await follow(page, "Cambiar fechas y plazas");
    await main(page).getByLabel("Último día para renovar").fill("2026-10-01");
    await press(page, "Guardar y revisar");
    await expect(main(page)).toContainText("Ese día ya ha pasado. Pon uno posterior.");
    await expect(main(page).getByLabel("Último día para renovar")).toBeFocused();
    await main(page).getByLabel("Último día para renovar").fill("2027-07-20");
    await main(page).getByLabel("Tropa").fill("muchas");
    await press(page, "Guardar y revisar");
    await expect(main(page)).toContainText("Pon un número de 0 a 999, o déjalo vacío.");
    await main(page).getByLabel("Tropa").fill("");
    await press(page, "Guardar y revisar");
    await title(page, "Ronda 2027–28");
    await expect(main(page)).toContainText(/7, sin límite/);
    await expect(main(page)).toContainText("Hasta el 20 jul 2027");
  });

  test("cancelling it and preparing another, with the dates already put", async ({ page }) => {
    await open(page, "ronda");
    await press(page, "Cancelar esta ronda");
    await expect(dialog(page)).toContainText("Ninguna familia la ha visto");
    await confirm(page, "Cancelar esta ronda");
    await follow(page, "Preparar la próxima ronda");
    await title(page, "Preparar la ronda 2027–28");
    await expect(main(page).getByLabel("Empieza")).toHaveValue("2027-09-01");
    await expect(main(page).getByLabel("Acaba")).toHaveValue("2028-08-31");
    await press(page, "Guardar y revisar");
    await expect(main(page)).toContainText("Pon hasta qué día se puede renovar.");
    await main(page).getByLabel("Último día para renovar").fill("2027-07-15");
    // What was written is still there when coming back.
    await follow(page, "Cancelar");
    await follow(page, "Preparar la próxima ronda");
    await expect(main(page).getByLabel("Último día para renovar")).toHaveValue("2027-07-15");
    await press(page, "Guardar y revisar");
    await title(page, "Ronda 2027–28");
    // Nobody had been kept in this one.
    await expect(row(page, "Hugo Navarro Gil")).toContainText("Cambia de sección");
  });

  test("if a colleague changes its dates meanwhile, both changes stay", async ({ page }) => {
    await open(page, "ronda");
    await follow(page, "Cambiar fechas y plazas");
    await main(page).getByLabel("Nombre", { exact: true }).fill("Aniversario");
    await simulate(page, { scenario: "overtaken" });
    await press(page, "Guardar y revisar");
    await expect(main(page).getByRole("alert")).toContainText("Otra persona del kraal ha cambiado esta ronda");
    await expectNoAxeProblems(page);
    await press(page, "Seguir");
    await expect(main(page).getByLabel("Último día para renovar")).toHaveValue("2027-07-31");
    await expect(main(page).getByLabel("Tropa")).toHaveValue("9");
    await expect(main(page).getByLabel("Nombre", { exact: true })).toHaveValue("Aniversario");
    await press(page, "Guardar y revisar");
    await title(page, "Ronda Aniversario");
    await expect(main(page)).toContainText("Hasta el 31 jul 2027");
  });

  test("if a colleague opens it meanwhile, it is said and seen", async ({ page }) => {
    await open(page, "ronda");
    await simulate(page, { scenario: "overtaken" });
    await press(page, "Cancelar esta ronda");
    await confirm(page, "Cancelar esta ronda");
    await expect(dialog(page).getByRole("alert")).toContainText("La ronda ha cambiado mientras la revisabas.");
    await confirm(page, "Seguir");
    await title(page, "Renovación 2027–28");
  });
});

test.describe("while it is open", () => {
  test("the figures filter, and each one says the last that happened", async ({ page }) => {
    await open(page, "renovacion");
    await expect(main(page)).toContainText(/4 de 15\s*han renovado/);
    await expect(main(page)).toContainText("Hasta el jue 15 jul. Quedan 15 días.");
    await expect(page.getByRole("row").nth(1)).toContainText("No continúa");
    await press(page, "Renovadas");
    await expect(page.getByRole("row")).toHaveCount(5);
    await expect(row(page, "Nora Herrero Campos")).toContainText("Renovada el dom 20 jun");
    await chooseFilter(page, "Cómo va", "Todos");
    await chooseFilter(page, "Sección", "Clan");
    await expect(page.getByRole("row")).toHaveCount(3);
    await expectNoAxeProblems(page);
  });

  test("reminding everybody, once a day, and only some", async ({ page }) => {
    await open(page, "renovacion");
    await startChoosing(page);
    await page.getByRole("checkbox", { name: /Vera Molina Soto/ }).click();
    await page.getByRole("checkbox", { name: /Irene Ortega Pardo/ }).click();
    await page.getByRole("button", { name: "Recordar a su familia" }).click();
    await expect(dialog(page)).toContainText("Llegará un correo a la familia de 1 educando.");
    await expect(dialog(page)).toContainText("1 ya ha renovado o no continúa");
    await confirm(page, "Enviar recordatorio");
    await expect(page.getByText("Recordatorio enviado a 2 personas.")).toBeVisible();
    await expect(row(page, "Vera Molina Soto")).toContainText("Recordado el mié 30 jun");
    const everybody = main(page).getByRole("button", { name: /^Recordar a \d+ personas$/ });
    const label = (await everybody.textContent())!;
    await everybody.click();
    await expectNoAxeProblems(page);
    await confirm(page, label);
    await expect(main(page)).toContainText("Ya lo habían recibido hoy: 2 personas.");
    await expect(everybody).toHaveCount(0);
    await expect(main(page)).toContainText("Hoy ya se lo has recordado a todas las familias");
  });

  test("its term only gets longer", async ({ page }) => {
    await open(page, "renovacion");
    await press(page, "Ampliar el plazo");
    await dialog(page).getByLabel("Nuevo último día").fill("2027-07-10");
    await confirm(page, "Ampliar el plazo");
    await expect(dialog(page)).toContainText("Pon un día posterior al jue 15 jul.");
    await dialog(page).getByLabel("Nuevo último día").fill("2027-07-31");
    await confirm(page, "Ampliar el plazo");
    await expect(page.getByText("Plazo ampliado hasta el sáb 31 jul.")).toBeVisible();
    await expect(main(page)).toContainText("Quedan 31 días.");
  });

  test("when it is over, nobody is reminded: it is extended", async ({ page }) => {
    await open(page, "renovacion");
    await setDay(page, "2027-07-16");
    await page.reload();
    await expect(main(page)).toContainText("Acabó el jue 15 jul. Nadie puede renovar si no lo amplías.");
    await expect(main(page).getByRole("button", { name: /^Recordar/ })).toHaveCount(0);
    await expect(main(page).getByRole("button", { name: "Ampliar el plazo" })).toBeVisible();
    await page.goto("/censo");
    await expect(main(page)).toContainText("El plazo para renovar la ronda 2027–28 acabó el 15 jul 2027.");
  });

  test("the secretary sees who does not go on, handles it, and nothing else", async ({ page }) => {
    await setDay(page, RENEWAL_DAY);
    await simulate(page, { persona: "secretary" });
    const count = recordRequests(page);
    await page.goto("/censo");
    await expect(main(page)).toContainText("2 educandos no continúan la próxima ronda.");
    await follow(page, "Ver la renovación");
    await title(page, "Renovación 2027–28");
    await expect(main(page)).toContainText("2 bajas por tramitar");
    await expect(main(page)).toContainText(/Irene Ortega Pardo\s*Manada\. Lo dijo el jue 24 jun/);
    await expect(main(page)).not.toContainText("Nora");
    await expect(main(page).getByRole("button")).toHaveCount(0);
    expect(count(/kraal\/rounds(\?|$)/)).toBe(0);
    await expectNoAxeProblems(page);
    await follow(page, "Tramitar baja de Vega Montes Rey");
    await expect(page).toHaveURL(/\/baja$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Vega Montes Rey");
  });

  test("the bell leads to it, and the rest of the kraal does not see it", async ({ page }) => {
    await setDay(page, RENEWAL_DAY);
    await simulate(page, { persona: "secretary" });
    await page.goto("/familias");
    await page.getByRole("button", { name: /pendiente/i }).first().click();
    await page.getByRole("link", { name: /No continúan la próxima ronda/ }).click();
    await title(page, "Renovación 2027–28");
    await simulate(page, { persona: "scouter" });
    await page.goto("/censo");
    await expect(main(page)).not.toContainText(/renovación|próxima ronda/);
    await page.goto(`/censo/renovacion/${ROUND}`);
    await expect(main(page)).toContainText("Tu cargo no permite hacer esto");
  });
});
