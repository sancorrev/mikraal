import { expect, test, type Page } from "@playwright/test";
import { renewalDeadlineSeenBy, sayNotContinuing } from "../../e2e-support/family";
import { newFamilyOf, newParents } from "../../e2e-support/group";
import { addressesOf, IRENE, keptInBrowser, MARTA, NOTHING_KEPT, openAs, PABLO, resetClock, TOMAS } from "./helpers";

// Package 10, from the kraal web, against the real backend. Brezo's next round stays prepared: opening it would show it to
// every family of the other tests. The open one is Drago's, as the seed leaves it. All made up.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const title = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();

test.beforeAll(() => resetClock());

test("who changes section in the next round, and keeping somebody one more year", async ({ page }) => {
  test.setTimeout(90_000);
  // Twelve in 2027: from the cubs to the troop.
  const family = await newFamilyOf({ name: "Jara", birthDate: "2015-04-04" });
  const jara = `Jara ${family.surnames}`;
  await openAs(page, MARTA, "/censo");
  await page.getByRole("link", { name: "Revisar la ronda" }).click();
  await title(page, "Ronda 2027–28");
  await expect(row(page, jara)).toContainText(/Manada\s*Tropa\s*Cambia de sección/);
  await row(page, jara).getByRole("checkbox").click();
  await page.getByRole("button", { name: "Que se queden este año" }).click();
  await expect(row(page, jara)).toContainText("Se queda este año");
  await page.reload();
  await expect(row(page, jara)).toContainText("Se queda este año");
  await page.getByRole("button", { name: "Abrir renovación" }).click();
  await expect(dialog(page)).toContainText(/Avisaremos a \d+ familias/);
  await dialog(page).getByRole("button", { name: /Volver a revisar|Cancelar/ }).click();
  await expect(page.getByRole("button", { name: "Abrir renovación" })).toBeVisible();
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("preparing the one after, changing its dates and cancelling it", async ({ page }) => {
  await openAs(page, MARTA, "/censo/renovacion/nueva");
  await expect(main(page).getByLabel("Nombre")).toHaveValue("2028–29");
  await expect(main(page).getByLabel("Empieza")).toHaveValue("2028-09-01");
  await main(page).getByLabel("Último día para renovar").fill("2028-07-15");
  await main(page).getByRole("button", { name: "Guardar y revisar" }).dblclick();
  await title(page, "Ronda 2028–29");
  await main(page).getByRole("link", { name: "Cambiar fechas y plazas" }).click();
  await main(page).getByLabel("Último día para renovar").fill("2028-07-31");
  await main(page).getByLabel("Tropa").fill("32");
  await main(page).getByRole("button", { name: "Guardar y revisar" }).click();
  await expect(main(page)).toContainText("Hasta el 31 jul 2028");
  await expect(main(page)).toContainText(/Tropa\s*\d+ de 32/);
  await main(page).getByRole("button", { name: "Cancelar esta ronda" }).click();
  await dialog(page).getByRole("button", { name: "Cancelar esta ronda" }).click();
  // Back in the roster, where the next one is again the one that was already prepared.
  await title(page, "Censo");
  await expect(main(page)).toContainText("La ronda 2027–28 está preparada");
});

test("two people changing the same round: the second one is told, and both changes stay", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const exact = (where: Page, label: string) => main(where).getByLabel(label, { exact: true });
  await openAs(page, MARTA, "/censo/renovacion/nueva");
  await exact(page, "Último día para renovar").fill("2028-07-15");
  await main(page).getByRole("button", { name: "Guardar y revisar" }).click();
  await title(page, "Ronda 2028–29");
  await main(page).getByRole("link", { name: "Cambiar fechas y plazas" }).click();
  await exact(page, "Tropa").fill("32");

  const other = await browser.newPage();
  await openAs(other, MARTA, new URL(page.url()).pathname);
  await exact(other, "Último día para renovar").fill("2028-07-31");
  await main(other).getByRole("button", { name: "Guardar y revisar" }).click();
  await expect(main(other)).toContainText("Hasta el 31 jul 2028");
  await other.close();

  await main(page).getByRole("button", { name: "Guardar y revisar" }).click();
  await expect(main(page).getByRole("alert")).toContainText("Otra persona del kraal ha cambiado esta ronda");
  await main(page).getByRole("button", { name: "Seguir" }).click();
  await expect(exact(page, "Último día para renovar")).toHaveValue("2028-07-31");
  await expect(exact(page, "Tropa")).toHaveValue("32");
  await main(page).getByRole("button", { name: "Guardar y revisar" }).click();
  await expect(main(page)).toContainText("Hasta el 31 jul 2028");
  await expect(main(page)).toContainText(/Tropa\s*\d+ de 32/);
  await main(page).getByRole("button", { name: "Cancelar esta ronda" }).click();
  await dialog(page).getByRole("button", { name: "Cancelar esta ronda" }).click();
  await title(page, "Censo");
});

test("an open renewal: who does not go on, reminding one family and giving more time", async ({ page }) => {
  test.setTimeout(120_000);
  const [family] = await newParents("Drago 77", ["Nira", "Zeus"]);
  const [nira, zeus] = family.children;
  await sayNotContinuing(family, nira!);
  const asked = addressesOf(page);
  await openAs(page, TOMAS, "/censo");
  await page.getByRole("link", { name: "Ver la renovación" }).click();
  await title(page, "Renovación 2027–28");
  await expect(row(page, `Nira ${family.surnames}`)).toContainText("No continúa");
  const waiting = row(page, `${zeus!.name} ${family.surnames}`);
  await expect(waiting).toContainText(/Sin empezar\s*Sin recordar/);
  await waiting.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Recordar a su familia" }).click();
  await dialog(page).getByRole("button", { name: "Enviar recordatorio" }).dblclick();
  await expect(page.getByText("Recordatorio enviado a 2 personas.")).toBeVisible();
  await expect(waiting).toContainText("Recordado");
  await page.getByRole("searchbox").fill(family.surnames);
  await expect(page.getByRole("row")).toHaveCount(3);
  expect(asked.filter((address) => decodeURIComponent(address).includes(family.surnames))).toEqual([]);

  await main(page).getByRole("button", { name: "Ampliar el plazo" }).click();
  const field = dialog(page).getByLabel("Nuevo último día");
  // A day more each time this runs: the term of the seed's group only gets longer.
  const until = new Date(Date.parse(await renewalDeadlineSeenBy(family)) + 86_400_000).toISOString().slice(0, 10);
  await field.fill(until);
  await dialog(page).getByRole("button", { name: "Ampliar el plazo" }).click();
  await expect(page.getByText(/^Plazo ampliado hasta el/)).toBeVisible();
  expect(await renewalDeadlineSeenBy(family)).toBe(until);
});

test("the next round is the group coordination's: neither a section's nor the secretary finds it", async ({ page, browser }) => {
  await openAs(page, IRENE, "/censo");
  await expect(page.getByRole("table", { name: "Educandos" })).toBeVisible();
  await expect(main(page)).not.toContainText(/próxima ronda|renovación/i);
  await page.goto("/censo/renovacion/nueva");
  await expect(main(page)).toContainText("Tu cargo no permite hacer esto");
  const secretary = await browser.newPage();
  // With the renewal not open, there is nothing to handle yet.
  await openAs(secretary, PABLO, "/censo");
  await expect(secretary.getByRole("table", { name: "Educandos" })).toBeVisible();
  await expect(secretary.getByRole("link", { name: "Ver la renovación" })).toHaveCount(0);
  await secretary.close();
});
