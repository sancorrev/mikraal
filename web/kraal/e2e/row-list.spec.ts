import { expect, test, type Page } from "@playwright/test";
import { chooseFilter, enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, simulate, startChoosing, TYPES } from "./helpers";

// The tables on a phone: a line for each row, that opens it, and a moment of its own for choosing several. All invented.

const PHONE = { width: 360, height: 740 };
test.beforeEach(async ({ page }) => page.setViewportSize(PHONE));

const people = (page: Page) => page.getByRole("list", { name: "Educandos" }).getByRole("listitem");
const person = (page: Page, name: string) => people(page).filter({ hasText: name });
const box = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(`Seleccionar a ${name}`) });
const start = (page: Page) => page.getByRole("button", { name: "Seleccionar", exact: true });
const dock = (page: Page) => page.locator('[data-slot="selection-dock"]');
const bar = (page: Page) => page.getByRole("group", { name: "Acciones para la selección" });
const askButton = (page: Page) => bar(page).getByRole("button", { name: "Pedir documento" });
const dialog = (page: Page) => page.getByRole("dialog");

/** Where each thing of the list is in the page, however far down it has been scrolled. */
const places = (page: Page) =>
  people(page).evaluateAll((all) =>
    all.flatMap((one) =>
      [...one.querySelectorAll("div > span")].map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y + window.scrollY, width, height].map(Math.round);
      }),
    ),
  );

async function askFor(page: Page, ...names: string[]) {
  await startChoosing(page);
  for (const name of names) await box(page, name).click();
  await askButton(page).click();
  await dialog(page).getByLabel("Documento").selectOption({ value: TYPES.healthCard });
  await dialog(page).getByRole("button", { name: "Pedir a las familias" }).click();
  await expect(dialog(page)).toHaveCount(0);
}

test("the whole line opens the record, wherever it is pressed", async ({ page }) => {
  await open(page, "educandos");
  const { width, height } = (await person(page, "Leo Castillo").boundingBox())!;
  await person(page, "Leo Castillo").click({ position: { x: width - 8, y: height - 4 } });
  await expect(page.getByRole("heading", { level: 1, name: /Leo Castillo/ })).toBeVisible();
});

test("each one says only what asks for something, and it is whole", async ({ page }) => {
  await open(page, "educandos");
  await expect(person(page, "Lucía Herrero")).toContainText(/Tropa.*Ana Campos.*Falta 1 documento/);
  await expect(person(page, "Vega Montes")).toContainText(/Faltan 2 documentos.*Sin cuenta en la app/);
  await expect(person(page, "Sofía Navarro")).toContainText(/Mayor de edad.*Al día/);
  await expect(person(page, "Noa Ferrer")).toContainText("No autoriza: Derechos de imagen");
});

test("choosing moves nothing of the list, and the line that was pressed does not open", async ({ page }) => {
  await open(page, "educandos");
  const before = await places(page);
  await start(page).click();
  expect(await places(page)).toEqual(before);
  await expect(bar(page)).toContainText("Nadie seleccionado");
  await person(page, "Lucía Herrero").click();
  await expect(box(page, "Lucía Herrero")).toBeChecked();
  await expect(bar(page)).toContainText("1 seleccionado");
  expect(await places(page)).toEqual(before);
  await expect(page).toHaveURL(/\/censo$/);
});

test("with nobody chosen there is nothing to ask for, and it does not open", async ({ page }) => {
  await open(page, "educandos");
  await start(page).click();
  await expect(askButton(page)).toHaveAttribute("aria-disabled", "true");
  await askButton(page).click({ force: true });
  await expect(dialog(page)).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Seleccionar todo" }).click();
  await expect(bar(page)).toContainText("6 seleccionados");
  await expect(askButton(page)).toHaveAttribute("aria-disabled", "false");
});

test("leaving it, from above or from below, leaves nobody chosen and the focus where it started", async ({ page }) => {
  await open(page, "educandos");
  for (const way of ["Cancelar", "Dejar de seleccionar"]) {
    await start(page).press("Enter");
    await box(page, "Leo Castillo").press("Space");
    await page.getByRole("button", { name: way }).press("Enter");
    await expect(bar(page)).toHaveCount(0);
    await expect(start(page)).toBeFocused();
    await expect(page.getByRole("link", { name: /Leo Castillo/ })).toBeVisible();
  }
  await start(page).click();
  await expect(bar(page)).toContainText("Nadie seleccionado");
});

test("the bar is always in view, and whoever uses the keyboard never lands behind it", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 480 });
  await open(page, "censo");
  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  await page.getByRole("checkbox", { name: "Seleccionar todo" }).focus();
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press("Tab");
    const hidden = await page.evaluate(() => {
      const focused = document.activeElement!;
      const area = focused.closest("li") ?? focused;
      const cover = document.querySelector('[data-slot="selection-dock"]')!;
      return !cover.contains(focused) && area.getBoundingClientRect().bottom > cover.getBoundingClientRect().top + 1;
    });
    expect(hidden).toBe(false);
  }
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = (await people(page).last().boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual((await dock(page).boundingBox())!.y);
});

test("asking: it is confirmed where it was asked for, with the focus, and who has been asked is marked", async ({ page }) => {
  await open(page, "educandos");
  await askFor(page, "Lucía Herrero", "Iker Prieto");
  await expect(dock(page).getByRole("status")).toContainText("Documento pedido.");
  await expect(dock(page)).toBeFocused();
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Iker Prieto/ })).toBeVisible();
  await expect(person(page, "Iker Prieto")).toContainText("Recién pedido");
  // Hers was under review: she has not been asked for it.
  await expect(person(page, "Lucía Herrero")).not.toContainText("Recién pedido");
  await dock(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(dock(page)).toHaveText("");
  await start(page).click();
  await expect(bar(page)).toContainText("Nadie seleccionado");
});

test("closing the dialog without asking keeps who was chosen", async ({ page }) => {
  await open(page, "educandos");
  await start(page).click();
  await box(page, "Vega Montes").click();
  await askButton(page).click();
  await page.keyboard.press("Escape");
  await expect(askButton(page)).toBeFocused();
  await expect(bar(page)).toContainText("1 seleccionado");
});

test("filtering while choosing: only who is in view counts, and with nobody left there is still a way out", async ({ page }) => {
  await open(page, "educandos");
  await start(page).click();
  for (const name of ["Lucía Herrero", "Leo Castillo"]) await box(page, name).click();
  await chooseFilter(page, "Sección", "Manada");
  await expect(bar(page)).toContainText("1 seleccionado");
  await page.getByRole("searchbox").fill("zzz");
  await expect(page.getByText("Nadie coincide")).toBeVisible();
  await expect(bar(page)).toContainText("Nadie seleccionado");
  await page.getByRole("button", { name: "Dejar de seleccionar" }).click();
  await expect(bar(page)).toHaveCount(0);
});

test("whoever reviews nothing is not offered to choose", async ({ page }) => {
  await simulate(page, { persona: "scouter" });
  await open(page, "educandos");
  await page.waitForLoadState("networkidle");
  await expect(people(page).first()).toBeVisible();
  await expect(start(page)).toHaveCount(0);
});

test("turning the phone, or making the window wider, keeps who was chosen", async ({ page }) => {
  await open(page, "educandos");
  await start(page).click();
  await box(page, "Vega Montes").click();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole("table", { name: "Educandos" })).toBeVisible();
  await expect(box(page, "Vega Montes")).toBeChecked();
  await page.setViewportSize(PHONE);
  await expect(bar(page)).toContainText("1 seleccionado");
});

test("inviting several from Familias, and it is confirmed below", async ({ page }) => {
  await open(page, "tutores");
  await start(page).click();
  await page.getByRole("checkbox", { name: /Seleccionar a Rosa Rey/ }).click();
  await bar(page).getByRole("button", { name: "Invitar", exact: true }).click();
  await dialog(page).getByLabel("Correo de Rosa Rey").fill("rosa.rey@example.com");
  await dialog(page).getByRole("checkbox").click();
  await dialog(page).getByRole("button", { name: "Enviar invitación" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(dock(page).getByRole("status")).not.toBeEmpty();
  await expect(page.getByRole("listitem").filter({ hasText: "Rosa Rey" })).toContainText("Invitación enviada");
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  test(`choosing and done · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "educandos");
    await start(page).click();
    await box(page, "Lucía Herrero").click();
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`educandos-elegir-360-${theme}.png`);
    await box(page, "Lucía Herrero").click();
    await askFor(page, "Iker Prieto", "Vega Montes");
    await expect(person(page, "Vega Montes")).toContainText("Recién pedido");
    await expectNoAxeProblems(page);
    await expect(page).toHaveScreenshot(`educandos-pedido-360-${theme}.png`);
  });
}

test("choosing with the text at 200 %", async ({ page }) => {
  await open(page, "educandos");
  await enlargeText(page);
  await start(page).click();
  await box(page, "Lucía Herrero").click();
  await expectNoSidewaysScroll(page);
  await expect(askButton(page)).toBeInViewport({ ratio: 1 });
  await expect(page).toHaveScreenshot("educandos-elegir-360-letra-200.png");
});
