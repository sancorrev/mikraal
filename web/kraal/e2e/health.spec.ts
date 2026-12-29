import { expect, test, type Page } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, HEALTH_WORDS, open, recordRequests, simulate, waiting, watchForLeaks } from "./helpers";

// Package 07, from the side of the kraal. Each opening is written down by the server: here they are counted.

const OPENINGS = /GET .*\/health-change-requests\/./;
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name: `Ficha de salud de ${name}` });
const opener = (page: Page) => page.getByRole("button", { name: "Abrir el cambio" });
const LUCIA = "/solicitudes/salud/0193f1a0-0000-7000-8000-0000000ea001";

async function choose(page: Page, name: string) {
  await waiting(page, name).click();
  await expect(heading(page, name)).toBeVisible();
}
async function review(page: Page, name: string) {
  await choose(page, name);
  await opener(page).click();
  await expect(page.getByText("Has abierto datos de salud:")).toBeVisible();
}
const healthInView = async (page: Page) => HEALTH_WORDS.test((await page.locator("body").textContent()) ?? "");

test.describe("opening", () => {
  test("the list says whose and when, and choosing one asks for nothing: it warns first", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "salud");
    await expect(waiting(page, "Lucía Herrero")).toHaveText(/^Lucía Herrero\s*sáb 31 oct\s*Tropa · Cambio en la ficha de salud$/);
    await choose(page, "Lucía Herrero");
    await expect(page.getByText(/Cada vez que los abras quedará registrado, y la familia verá quién y cuándo/)).toBeVisible();
    expect(count(OPENINGS)).toBe(0);
    expect(await healthInView(page)).toBe(false);
  });

  test("one press, even a double one, is one opening, and neither the connection nor the focus make another", async ({ page, context }) => {
    const count = recordRequests(page);
    await open(page, "salud");
    await choose(page, "Lucía Herrero");
    await opener(page).dblclick();
    await expect(page.getByText("Has abierto datos de salud:")).toBeVisible();
    await expect(page.locator(":focus")).toContainText("Medicación");
    await context.setOffline(true);
    await context.setOffline(false);
    await page.evaluate(() => {
      window.dispatchEvent(new Event("online"));
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.getByRole("button", { name: "Ver lo que no cambia" }).click();
    await page.getByRole("button", { name: "Rechazar" }).click();
    await page.keyboard.press("Escape");
    expect(count(OPENINGS)).toBe(1);
  });

  test("if it fails it is not repeated: it says so and waits to be pressed", async ({ page }) => {
    const count = recordRequests(page);
    await page.route("**/health-change-requests/*", (route) =>
      route.fulfill({ status: 503, contentType: "application/problem+json", body: '{"status":503,"code":"unavailable"}' }),
    );
    await open(page, "salud");
    await choose(page, "Lucía Herrero");
    await opener(page).click();
    await expect(page.locator("main").getByRole("alert").filter({ hasText: "mikraal no responde ahora" })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(count(OPENINGS)).toBe(1);
    await page.unroute("**/health-change-requests/*");
    await opener(page).click();
    await expect(page.getByText("Has abierto datos de salud:")).toBeVisible();
    expect(count(OPENINGS)).toBe(2);
  });

  test("an answer that arrives late is not shown over another person", async ({ page }) => {
    let arrive = () => {};
    const late = new Promise<void>((resolve) => (arrive = resolve));
    await page.route("**/health-change-requests/*", async (route) => {
      await late;
      await route.continue().catch(() => {});
    });
    await open(page, "salud");
    await choose(page, "Lucía Herrero");
    await opener(page).click();
    await choose(page, "Leo Castillo");
    arrive();
    await page.waitForTimeout(600);
    await expect(opener(page)).toBeVisible();
    expect(await healthInView(page)).toBe(false);
  });

  test("whoever does not review it is not offered to open it, not even with the address", async ({ page }) => {
    const count = recordRequests(page);
    await simulate(page, { persona: "secretary" });
    await page.goto(LUCIA);
    await expect(page.getByText("Este cambio ya no espera respuesta, o tu cargo no puede verlo.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Cambios de salud/ })).toHaveCount(0);
    await expect(opener(page)).toHaveCount(0);
    expect(count(OPENINGS)).toBe(0);
  });

  test("whoever coordinates a section sees only theirs", async ({ page }) => {
    await simulate(page, { persona: "section-coordinator" });
    await open(page, "salud");
    await expect(waiting(page, "Iker Prieto")).toBeVisible();
    await expect(waiting(page, "Leo Castillo")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Cambios de salud/ })).toContainText("2");
  });
});

test.describe("it goes away", () => {
  test("on choosing another one, going back and leaving the page", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    await choose(page, "Leo Castillo");
    expect(await healthInView(page)).toBe(false);
    await page.goBack();
    await expect(heading(page, "Lucía Herrero")).toBeVisible();
    await expect(opener(page)).toBeVisible();
    expect(await healthInView(page)).toBe(false);
    await opener(page).click();
    await expect(page.getByText("Has abierto datos de salud:")).toBeVisible();
    await page.locator("main").getByRole("link", { name: /^Documentos/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Documentos" })).toBeVisible();
    expect(await healthInView(page)).toBe(false);
  });

  test("when the browser keeps the page to show it again", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    const isThere = await page.evaluate((words) => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      return new RegExp(words).test(document.body.textContent ?? "");
    }, HEALTH_WORDS.source);
    expect(isThere).toBe(false);
  });

  test("when the session ends", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    await simulate(page, { scenario: "session-ended" });
    await page.getByRole("button", { name: "Aprobar cambio" }).click();
    await expect(page.getByRole("heading", { name: "Tu sesión se ha cerrado" })).toBeVisible();
    expect(await healthInView(page)).toBe(false);
  });

  test("it never reaches the storage, the caches, the addresses, the title, the history or the console", async ({ page }) => {
    const leaks = watchForLeaks(page, new RegExp(`${HEALTH_WORDS.source}|Sin lactosa|Quedamos así`));
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
    await page.getByRole("button", { name: "Corregir: Dieta" }).click();
    await page.getByRole("group", { name: "Dieta" }).getByRole("button", { name: "Sí" }).click();
    await page.getByRole("textbox", { name: "Qué hay que saber" }).fill("Sin lactosa");
    await page.getByRole("textbox", { name: /Mensaje para la familia/ }).fill("Quedamos así.");
    expect(await leaks()).toEqual([]);
    await page.getByRole("dialog").getByRole("button", { name: "Ajustar y aprobar" }).click();
    await expect(page.getByText("Aprobada con ajustes la ficha de salud de Lucía Herrero.")).toBeVisible();
    expect(await leaks()).toEqual([]);
    expect(await healthInView(page)).toBe(false);
  });
});

test.describe("answering", () => {
  test("only what changes, with «No» and unanswered told apart, and the rest if it is wanted", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    const table = page.getByRole("table", { name: "Ficha de salud de Lucía Herrero" });
    await expect(table.getByRole("row")).toHaveCount(4);
    await expect(table.getByRole("row", { name: /^Medicación/ })).toContainText(/Cambia.*1 cápsula.*2 cápsulas.*Calmazul/);
    const conditions = table.getByRole("row", { name: /^Enfermedades/ }).getByRole("cell");
    await expect(conditions.nth(1)).toContainText("Sin contestar");
    await expect(conditions.nth(2)).toContainText(/No$/);
    await expect(table).not.toContainText("Macadamias");
    await expect(page.getByText(/^No cambia: Alergias, Dieta, Otras observaciones, ¿Sabe nadar\?/)).toBeVisible();
    await page.getByRole("button", { name: "Ver lo que no cambia" }).click();
    await expect(page.getByText("Macadamias")).toBeVisible();
  });

  test("a first record is read whole: there is nothing to compare it with", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Iker Prieto");
    await expect(page.getByRole("heading", { name: /Es su primera ficha/ })).toBeVisible();
    await expect(page.getByText("Sin contestar")).toHaveCount(5);
    await page.getByRole("button", { name: "Aprobar ficha" }).dblclick();
    await expect(page.getByText("Aprobada la ficha de salud de Iker Prieto.")).toBeVisible();
    await expect(heading(page, "Leo Castillo")).toBeVisible();
    // The next one waits to be opened.
    await expect(opener(page)).toBeVisible();
    await expect(page.getByRole("link", { name: /^Cambios de salud/ })).toContainText("2");
  });

  test("adjusting: it says the family will see it, asks for a real correction and sends only what was corrected", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/La familia verá qué has cambiado, junto a lo que envió/)).toBeVisible();
    const confirm = dialog.getByRole("button", { name: "Ajustar y aprobar" });
    await confirm.click();
    await expect(dialog.getByRole("alert")).toContainText("No has cambiado nada.");
    await dialog.getByRole("button", { name: "Corregir: Medicación" }).click();
    await expect(dialog.getByRole("group", { name: "Medicación" }).getByRole("button", { name: "Sí" })).toBeFocused();
    const name = dialog.getByRole("textbox", { name: "Nombre" }).last();
    await name.fill("");
    await confirm.click();
    await expect(dialog.getByRole("alert")).toContainText("Escribe el nombre de cada medicamento.");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await dialog.getByRole("button", { name: "Quitar", exact: true }).click();
    const sent = page.waitForRequest(/adjust/);
    await confirm.click();
    const { content, familyMessage } = (await sent).postDataJSON();
    expect(content.medication.items).toEqual([{ name: "Respirolina", dose: "2 cápsulas", schedule: "Con el desayuno", carriesIt: false }]);
    expect(content.allergies.items[0].what).toBe("Macadamias");
    expect(familyMessage).toBeUndefined();
    await expect(page.getByText("Aprobada con ajustes la ficha de salud de Lucía Herrero.")).toBeVisible();
  });

  test("rejecting needs a message, which the family reads", async ({ page }) => {
    await open(page, "salud");
    await review(page, "Leo Castillo");
    await page.getByRole("button", { name: "Rechazar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Sigue valiendo la ficha que ya estaba aprobada/)).toBeVisible();
    await dialog.getByRole("button", { name: "Rechazar cambio" }).click();
    await expect(dialog.getByText("Escribe el motivo.")).toBeVisible();
    await dialog.getByRole("textbox", { name: "Motivo" }).fill("¿Es el derecho o el izquierdo?");
    const sent = page.waitForRequest(/reject/);
    await dialog.getByRole("button", { name: "Rechazar cambio" }).click();
    expect((await sent).postDataJSON()).toEqual({ familyMessage: "¿Es el derecho o el izquierdo?" });
    await expect(page.getByText("Rechazado el cambio en la ficha de salud de Leo Castillo.")).toBeVisible();
  });

  test("if somebody answers it first: it says so, keeps what was written, and does not open it again", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "salud");
    await review(page, "Lucía Herrero");
    await simulate(page, { scenario: "overtaken" });
    await page.getByRole("button", { name: "Rechazar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Motivo" }).fill("Falta la pauta.");
    await dialog.getByRole("button", { name: "Rechazar cambio" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Este cambio ya no espera respuesta");
    await expect(dialog.getByRole("textbox", { name: "Motivo" })).toHaveValue("Falta la pauta.");
    expect(await healthInView(page)).toBe(false);
    await dialog.getByRole("button", { name: "Seguir" }).click();
    await expect(heading(page, "Iker Prieto")).toBeVisible();
    expect(count(OPENINGS)).toBe(1);

    await opener(page).click();
    await page.getByRole("button", { name: "Aprobar ficha" }).click();
    await expect(page.getByRole("status").filter({ has: page.getByRole("button", { name: "Seguir" }) })).toContainText("Este cambio ya no espera respuesta");
    expect(await healthInView(page)).toBe(false);
    expect(count(OPENINGS)).toBe(2);
  });
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of [["escritorio", { width: 1440, height: 1000 }], ["1200", { width: 1200, height: 900 }], ["360", { width: 360, height: 800 }]] as const) {
    test(`closed, open and adjusting · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await open(page, "salud");
      const look = async (name: string, fullPage: boolean) => {
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`, { fullPage });
      };
      await choose(page, "Lucía Herrero");
      await look("salud-cerrada", true);
      await opener(page).click();
      await expect(page.getByText("Has abierto datos de salud:")).toBeVisible();
      await look("salud-revisar", true);
      await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
      await page.getByRole("button", { name: "Corregir: Medicación" }).click();
      await look("salud-ajustar", false);
    });
  }
}

test("the comparison with the text at 200 %, on a phone, and everything in it measures 48 or more", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "salud");
  await review(page, "Lucía Herrero");
  await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
  await page.getByRole("button", { name: "Corregir: Medicación" }).click();
  const small = await page.locator("[role=dialog] button").evaluateAll((all) =>
    all.map((el) => ({ name: el.textContent, box: el.getBoundingClientRect() })).filter(({ box }) => box.height < 48 || box.width < 48).map(({ name }) => name),
  );
  expect(small).toEqual([]);
  await page.keyboard.press("Escape");
  await enlargeText(page);
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("salud-revisar-360-letra-200.png", { fullPage: true });
});
