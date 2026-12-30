import { expect, test, type Page } from "@playwright/test";
import { chooseFilter, enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, goToArea, open, openAreas, recordRequests, simulate, waiting } from "./helpers";

// Package 04, from the side of the kraal.

const HUGO = "Hugo Sáez Lobo";
async function review(page: Page, name: string) {
  await waiting(page, name).click();
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
}

test("by section, with their places, the oldest first and what is worth knowing", async ({ page }) => {
  await open(page, "inscripciones");
  await expect(page.getByText("24 de 24 plazas")).toBeVisible();
  await expect(page.getByText("21 de 24 plazas")).toBeVisible();
  const troop = page.getByRole("button", { name: /Hugo|Olivia/ });
  await expect(troop).toHaveText([/Hugo.*Con hermanos en el grupo/, /Olivia/]);
  await expect(waiting(page, "Nora Quintana Gil")).toContainText("Puede estar repetida");
  await expect(waiting(page, "Inés Prado Luna")).toContainText("Mayor de edad");
});

test("whoever only coordinates a section sees that one, and has nowhere else to admit", async ({ page }) => {
  await simulate(page, { persona: "section-coordinator" });
  await page.goto("/solicitudes/inscripciones");
  await expect(page.getByRole("button", { name: /años en la ronda/ })).toHaveCount(2);
  await expect(page.locator("main")).not.toContainText(/Manada|Clan/);
  await review(page, "Olivia Marín Soler");
  await page.getByRole("button", { name: "Admitir" }).click();
  await expect(page.getByRole("dialog").getByRole("combobox")).toHaveCount(0);
});

test("whoever decides no applications does not see them, not even with the address", async ({ page }) => {
  await simulate(page, { persona: "secretary" });
  await page.goto("/solicitudes");
  await expect(page).toHaveURL(/\/solicitudes\/documentos$/);
  await expect((await openAreas(page)).filter({ hasText: "Inscripciones" })).toHaveCount(0);
  await page.goto("/solicitudes/inscripciones");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.getByText(HUGO)).toHaveCount(0);
});

test("over the cap, admitting asks for an express confirmation; then it goes to the next one, with the focus", async ({ page }) => {
  await open(page, "inscripciones");
  const count = recordRequests(page);
  await review(page, HUGO);
  await page.getByRole("button", { name: "Admitir" }).click();
  const dialog = page.getByRole("dialog", { name: "Admitir a Hugo" });
  await expect(dialog.getByText("Tropa pasará a 25 de 24")).toBeVisible();
  // Whoever applied starts with every right; the other, with none: the kraal decides them.
  await expect(dialog.getByRole("group", { name: /Elena Lobo Rey/ }).getByRole("checkbox", { checked: true })).toHaveCount(6);
  await expect(dialog.getByRole("group", { name: /Andrés Sáez Pino/ }).getByRole("checkbox", { checked: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Admitir" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Marca la casilla para admitir por encima del tope.");
  const over = dialog.getByRole("checkbox", { name: "Admitir por encima del tope" });
  await expect(over).toBeFocused();
  expect(count(/admit/)).toBe(0);

  await over.press("Space");
  await dialog.getByRole("group", { name: /Andrés/ }).getByRole("checkbox", { name: "Recoger" }).click();
  const sent = page.waitForRequest(/admit/);
  await dialog.getByRole("button", { name: "Admitir" }).dblclick();
  expect((await sent).postDataJSON()).toMatchObject({
    confirmOverCapacity: true,
    rights: expect.arrayContaining([{ index: 1, rights: ["pickup"] }]),
  });
  await expect(page.getByText(`Admitida la solicitud de ${HUGO}.`)).toBeVisible();
  expect(count(/admit/)).toBe(1);
  await expect(waiting(page, HUGO)).toHaveCount(0);
  await expect(page.getByText("25 de 24 plazas")).toBeVisible();
  await expect(page.getByRole("link", { name: /Solicitudes/ }).first()).toHaveAccessibleName(/17 por decidir/);
  // The next one is open, and the keyboard is there.
  await expect(page.getByRole("heading", { level: 2, name: "Olivia Marín Soler" })).toBeVisible();
  await expect(page.locator(":focus")).toContainText("Olivia Marín Soler");
});

test("filtering by a section, the next one is of that section, and when it runs out it goes on with the rest", async ({ page }) => {
  await open(page, "inscripciones");
  await chooseFilter(page, "Sección", "Clan");
  for (const [name, next] of [["Martín Ferrer Costa", "Inés Prado Luna"], ["Inés Prado Luna", "Olivia Marín Soler"]] as const) {
    await review(page, name);
    await page.getByRole("button", { name: "Poner en lista de espera" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Poner en lista de espera" }).click();
    await expect(page.getByRole("heading", { level: 2, name: next })).toBeVisible();
  }
});

test("the message for the family and the internal note cannot be taken for one another", async ({ page }) => {
  await open(page, "inscripciones");
  await review(page, HUGO);
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  const family = dialog.getByRole("group", { name: "Lo lee la familia" });
  const kraal = dialog.getByRole("group", { name: "Solo lo ve el kraal" });
  await expect(family.getByRole("textbox", { name: /Mensaje para la familia/ })).toBeVisible();
  await expect(kraal.getByRole("textbox", { name: /Nota interna/ })).toBeVisible();
  const colour = (box: typeof family) => box.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await colour(family)).not.toBe(await colour(kraal));
  await family.getByRole("textbox").fill("No quedan plazas.");
  await kraal.getByRole("textbox").fill("Hablarlo en el consejo.");
  const sent = page.waitForRequest(/reject/);
  await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
  expect((await sent).postDataJSON()).toEqual({ familyMessage: "No quedan plazas.", internalNote: "Hablarlo en el consejo." });
  await expect(page.getByText(`Rechazada la solicitud de ${HUGO}.`)).toBeVisible();
});

test("if somebody decides it first, it says what has happened, keeps what was written and goes on", async ({ page }) => {
  await open(page, "inscripciones");
  await review(page, HUGO);
  await simulate(page, { scenario: "overtaken" });
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  const note = dialog.getByRole("textbox", { name: /Nota interna/ });
  await note.fill("Hablarlo en el consejo.");
  await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Esta solicitud ya está admitida.");
  await expect(note).toHaveValue("Hablarlo en el consejo.");
  await dialog.getByRole("button", { name: "Seguir" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(waiting(page, HUGO)).toHaveCount(0);
});

test("if sending fails, what was written stays and it can be sent again", async ({ page }) => {
  await open(page, "inscripciones");
  await review(page, HUGO);
  await page.route("**/reject", (route) => route.abort("internetdisconnected"), { times: 1 });
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /Mensaje/ }).fill("No quedan plazas.");
  await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: /Mensaje/ })).toHaveValue("No quedan plazas.");
  await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
  await expect(page.getByText(/^Rechazada/)).toBeVisible();
});

test("from the waiting list, somebody without a section by age can only be admitted into one", async ({ page }) => {
  await open(page, "lista-de-espera");
  await review(page, "Abril Torres Nieto");
  await expect(page.getByRole("button", { name: "Poner en lista de espera" })).toHaveCount(0);
  await page.getByRole("button", { name: "Admitir" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Admitir" }).click();
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await dialog.getByRole("combobox").selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "Admitir" }).click();
  await expect(page.getByText("Admitida la solicitud de Abril Torres Nieto.")).toBeVisible();
});

test("putting somebody on the waiting list moves them there", async ({ page }) => {
  await open(page, "inscripciones");
  await review(page, "Olivia Marín Soler");
  await page.getByRole("button", { name: "Poner en lista de espera" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Poner en lista de espera" }).click();
  await expect(page.getByText("La solicitud de Olivia Marín Soler está en lista de espera.")).toBeVisible();
  await goToArea(page, "Lista de espera");
  await expect(waiting(page, "Olivia Marín Soler")).toBeVisible();
});

test("adults: whoever applied alone and whoever was signed up by the family are told apart", async ({ page }) => {
  await open(page, "inscripciones");
  await review(page, "Martín Ferrer Costa");
  await expect(page.getByText(/La envió la propia persona/)).toBeVisible();
  await expect(page.getByText("Familiares que podrán actuar en su nombre")).toBeVisible();
  await page.getByRole("button", { name: "Admitir" }).click();
  await expect(page.getByRole("dialog")).toContainText("llevará su propia ficha");
  await expect(page.getByRole("dialog").getByRole("checkbox", { checked: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await review(page, "Inés Prado Luna");
  await page.getByRole("button", { name: "Admitir" }).click();
  await expect(page.getByRole("dialog")).toContainText("la inscripción la hizo su familia");
});

test("only with the keyboard, from the list to the answer and back", async ({ page }) => {
  await open(page, "inscripciones");
  await waiting(page, HUGO).press("Enter");
  await expect(page.locator(":focus")).toContainText(HUGO);
  const reject = page.getByRole("button", { name: "Rechazar" });
  for (let i = 0; i < 15 && !(await reject.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(reject).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(reject).toBeFocused();
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of [["escritorio", { width: 1440, height: 1000 }], ["1200", { width: 1200, height: 900 }], ["360", { width: 360, height: 800 }]] as const) {
    test(`detail, admitting and rejecting · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await open(page, "inscripciones");
      await review(page, HUGO);
      const look = async (name: string, fullPage: boolean) => {
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`, { fullPage });
      };
      await look("inscripcion", true);
      await page.getByRole("button", { name: "Admitir" }).click();
      await look("admitir", false);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Rechazar" }).click();
      await look("rechazar", false);
    });
  }
}

for (const width of [360, 1200]) {
  test(`admitting with the text at 200 % · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, "inscripciones");
    await review(page, HUGO);
    await enlargeText(page);
    await expectNoSidewaysScroll(page);
    await page.getByRole("button", { name: "Admitir" }).click();
    const confirm = page.getByRole("dialog").getByRole("button", { name: "Admitir" });
    await confirm.scrollIntoViewIfNeeded();
    await expect(confirm).toBeInViewport();
    await expectNoSidewaysScroll(page);
    await expect(page).toHaveScreenshot(`admitir-${width}-letra-200.png`);
  });
}
