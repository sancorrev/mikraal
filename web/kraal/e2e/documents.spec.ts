import { expect, test, type Page } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, recordRequests, simulate, waiting } from "./helpers";

// Package 05, from the side of the kraal.

const CARD = "Tarjeta sanitaria de Lucía Herrero";
const FILES = /\/v1\/(kraal\/files|files\/content)/;
async function review(page: Page) {
  await waiting(page, "Lucía Herrero").click();
  await expect(page.getByRole("heading", { level: 2, name: CARD })).toBeVisible();
}

test("what was in force and what has arrived, side by side", async ({ page }) => {
  await open(page, "documentos");
  await review(page);
  await expect(page.getByRole("row", { name: /Fecha de caducidad/ })).toContainText(/Cambia.*20 nov 2026.*15 oct 2031/);
  await expect(page.getByText("Mientras lo revisas, sigue valiendo el documento aprobado el 2 oct 2025.")).toBeVisible();
});

test("a file is asked for only when it is pressed, one at a time, and never again by itself", async ({ page, context }) => {
  const count = recordRequests(page);
  await open(page, "documentos");
  await review(page);
  expect(count(FILES)).toBe(0);
  const picture = page.getByRole("button", { name: "Ver pagina-1.jpg" }).last();
  await picture.dblclick();
  await expect(page.getByRole("img", { name: "Imagen de pagina-1.jpg" })).toBeVisible();
  // The link and the file: once each, although it was pressed twice.
  expect(count(FILES)).toBe(2);
  await context.setOffline(true);
  await context.setOffline(false);
  await page.getByRole("button", { name: "Ampliar" }).click();
  expect(count(FILES)).toBe(2);
  await page.getByRole("button", { name: "Cerrar el archivo" }).click();
  await expect(picture).toBeFocused();
  await expect(page.getByRole("img", { name: /Imagen de/ })).toHaveCount(0);
});

test("if it cannot be opened, it says so and waits to be pressed again", async ({ page }) => {
  const count = recordRequests(page);
  await page.route("**/v1/files/content*", (route) =>
    route.fulfill({ status: 403, contentType: "application/problem+json", body: '{"status":403,"code":"link-expired"}' }),
  );
  await open(page, "documentos");
  await review(page);
  await page.getByRole("button", { name: "Ver tarjeta.pdf" }).click();
  await expect(page.locator("main").getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  expect(count(FILES)).toBe(2);
});

test("a PDF is drawn, page by page, and nothing inside it runs", async ({ page }) => {
  const alerts: string[] = [];
  const problems: string[] = [];
  page.on("dialog", (dialog) => {
    alerts.push(dialog.message());
    void dialog.dismiss();
  });
  page.on("pageerror", (error) => problems.push(error.message));
  await open(page, "documentos");
  await review(page);
  await page.getByRole("button", { name: "Ver tarjeta.pdf" }).click();
  const first = page.getByRole("img", { name: "Página 1 de tarjeta.pdf" });
  await expect(first).toBeVisible();
  // It is a drawing, with something in it: no frames, objects, links or forms of the file.
  await expect
    .poll(() => first.evaluate((el: HTMLCanvasElement) => el.getContext("2d")!.getImageData(0, 0, el.width, el.height).data.some((v, i) => i % 4 < 3 && v < 40)))
    .toBe(true);
  await expect(page.locator("iframe, object, embed")).toHaveCount(0);
  await page.getByRole("button", { name: "Página siguiente" }).press("Enter");
  await expect(page.getByText("Página 2 de 2")).toBeVisible();
  await expect(page.getByRole("img", { name: "Página 2 de tarjeta.pdf" })).toBeVisible();
  expect(alerts).toEqual([]);
  expect(problems).toEqual([]);
});

test("something that is neither a picture nor a PDF is not opened, whatever its name says", async ({ page }) => {
  await page.route("**/v1/files/content*", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<script>document.title='ran'</script>" }),
  );
  await open(page, "documentos");
  await review(page);
  await page.getByRole("button", { name: "Ver tarjeta.pdf" }).click();
  await expect(page.getByText(/No se puede mostrar este archivo/)).toBeVisible();
  expect(await page.title()).not.toBe("ran");
});

test("approving goes to the next one, says it, and a double press sends it once", async ({ page }) => {
  await open(page, "documentos");
  const count = recordRequests(page);
  await review(page);
  await page.getByRole("button", { name: "Aprobar documento" }).dblclick();
  await expect(page.getByText(`Aprobado: ${CARD}.`)).toBeVisible();
  expect(count(/approve/)).toBe(1);
  await expect(page.getByRole("heading", { level: 2, name: /Iker Prieto/ })).toBeVisible();
  await expect(page.locator(":focus")).toContainText("Iker Prieto");
  await expect(page.locator("main").getByRole("link", { name: /^Documentos/ })).toContainText("2");
});

test("an answer that arrives late does not take away the one opened meanwhile, nor what is being written", async ({ page }) => {
  let arrive = () => {};
  const late = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/approve", async (route) => {
    await late;
    await route.continue();
  });
  await open(page, "documentos");
  await review(page);
  await page.getByRole("button", { name: "Aprobar documento" }).click();
  await waiting(page, "Leo Castillo").click();
  await expect(page.getByRole("heading", { level: 2, name: /Leo Castillo/ })).toBeVisible();
  await page.getByRole("button", { name: "Rechazar" }).click();
  const reason = page.getByRole("textbox", { name: "Motivo" });
  await reason.fill("Falta la otra cara.");
  arrive();
  await expect(page.getByText(`Aprobado: ${CARD}.`)).toBeAttached();
  await expect(reason).toHaveValue("Falta la otra cara.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 2, name: /Leo Castillo/ })).toBeVisible();
});

test("resolving all of them ends with nothing to answer", async ({ page }) => {
  await open(page, "documentos");
  await review(page);
  for (const name of ["Lucía Herrero", "Iker Prieto", "Leo Castillo"]) {
    await expect(page.getByRole("heading", { level: 2, name: new RegExp(name) })).toBeVisible();
    await page.getByRole("button", { name: "Aprobar documento" }).click();
  }
  await expect(page.getByText("Nada por responder")).toBeVisible();
  await expect(page).toHaveURL(/\/solicitudes\/documentos$/);
});

test("rejecting needs a reason, which the family will read", async ({ page }) => {
  await open(page, "documentos");
  await review(page);
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Rechazar documento" }).click();
  await expect(dialog.getByText("Escribe el motivo.")).toBeVisible();
  const reason = dialog.getByRole("textbox", { name: "Motivo" });
  await expect(reason).toBeFocused();
  await reason.fill("Falta la otra cara.");
  await dialog.getByRole("button", { name: "Rechazar documento" }).click();
  await expect(page.getByText(`Rechazado: ${CARD}.`)).toBeVisible();
});

test("adjusting sends only what stays, and asks for something to have changed", async ({ page }) => {
  await open(page, "documentos");
  await review(page);
  await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Ajustar y aprobar" });
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("No has cambiado nada.");
  await dialog.getByRole("checkbox", { name: "pagina-1.jpg" }).click();
  await dialog.getByLabel("Fecha de caducidad").fill("2030-10-15");
  const sent = page.waitForRequest(/adjust/);
  await confirm.click();
  const body = (await sent).postDataJSON();
  expect(body.expiresOn).toBe("2030-10-15");
  expect(body.fileIds).toHaveLength(1);
  await expect(page.getByText(`Aprobado con ajustes: ${CARD}.`)).toBeVisible();
});

test("if somebody resolves it first, it says so in the dialog and in the page, and goes on", async ({ page }) => {
  await open(page, "documentos");
  await review(page);
  await simulate(page, { scenario: "overtaken" });
  await page.getByRole("button", { name: "Rechazar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Motivo" }).fill("Falta la otra cara.");
  await dialog.getByRole("button", { name: "Rechazar documento" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Otra persona del kraal ya lo ha aprobado");
  await expect(dialog.getByRole("textbox", { name: "Motivo" })).toHaveValue("Falta la otra cara.");
  await dialog.getByRole("button", { name: "Seguir" }).click();

  await expect(page.getByRole("heading", { level: 2, name: /Iker Prieto/ })).toBeVisible();
  await page.getByRole("button", { name: "Aprobar documento" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Otra persona del kraal ya lo ha aprobado" })).toBeVisible();
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("heading", { level: 2, name: /Leo Castillo/ })).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of [["escritorio", { width: 1440, height: 1000 }], ["1200", { width: 1200, height: 900 }], ["360", { width: 360, height: 800 }]] as const) {
    test(`detail, viewer and adjusting · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await open(page, "documentos");
      await review(page);
      const look = async (name: string, fullPage: boolean) => {
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`, { fullPage });
      };
      await look("documento-revisar", true);
      await page.getByRole("button", { name: "Ver pagina-1.jpg" }).last().click();
      await expect(page.getByRole("img", { name: "Imagen de pagina-1.jpg" })).toBeVisible();
      await look("documento-visor", true);
      await page.getByRole("button", { name: "Ajustar y aprobar" }).click();
      await look("documento-ajustar", false);
    });
  }
}

test("the detail with the viewer and the text at 200 %, on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "documentos");
  await review(page);
  await enlargeText(page);
  await page.getByRole("button", { name: "Ver tarjeta.pdf" }).click();
  await expect(page.getByRole("img", { name: "Página 1 de tarjeta.pdf" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("documento-360-letra-200.png", { fullPage: true });
});
