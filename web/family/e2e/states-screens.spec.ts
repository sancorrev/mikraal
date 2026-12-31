import { expect, test, type Page } from "@playwright/test";
import { documentPlace, documents, HEALTH_CARD, IMAGE_RIGHTS, inside, MARIO, noViolations, NORA, smallTargets, SOFIA_PRIETO } from "./inside-helpers";
import { cutTexts, settle } from "./screen-checks";

// Loading, errors and no connection, the same in every screen inside: here, one of each shape (decision S230).
test.use({ timezoneId: "Europe/Madrid" });

const INICIO = { at: "/inicio", api: "**/v1/family/home" };
const FICHA = { at: `/familia/${NORA}`, api: `**/v1/family/children/${NORA}` };
const DOCUMENTOS = { at: documents(NORA), api: `**/v1/family/children/${NORA}/documents` };
const DOCUMENTO = { at: documentPlace(NORA, HEALTH_CARD), api: `**/v1/family/children/${NORA}/documents/*` };
const FAMILIA = { at: "/familia", api: "**/v1/family/children" };
const FIRMAR = { at: `/firmar/${IMAGE_RIGHTS}/${MARIO}`, api: "**/v1/family/documents/*/text?*" };

const bigText = (page: Page) => page.evaluate(() => (document.documentElement.style.fontSize = "200%"));

/** At 390 and with text at 200 %, and nothing cut or too small to press. */
async function compare(page: Page, name: string, { halfway = false, whole = false } = {}) {
  await settle(page, { halfway });
  await expect(page).toHaveScreenshot(`${name}-390.png`);
  expect(await smallTargets(page)).toEqual([]);
  // At its end nothing is left under the bar at the bottom, wherever the fold is.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await noViolations(page, whole);
  await page.evaluate(() => window.scrollTo(0, 0));
  await bigText(page);
  await settle(page, { halfway });
  await expect(page).toHaveScreenshot(`${name}-letra-200.png`);
  expect(await cutTexts(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
}

for (const [name, { at, api }] of Object.entries({ inicio: INICIO, ficha: FICHA, documentos: DOCUMENTOS, documento: DOCUMENTO, familia: FAMILIA, firmar: FIRMAR })) {
  test(`${name} while it loads`, async ({ page }) => {
    await inside(page, "familia");
    const asked = page.waitForRequest(api);
    await page.route(api, () => {});
    await page.goto(at);
    await asked;
    await expect(page.getByRole("status").filter({ hasText: "Cargando" })).toHaveCount(1);
    await compare(page, `cargando-${name}`, { halfway: true });
  });
}

test("before knowing the group, the home already has its shape", async ({ page }) => {
  await inside(page, "familia");
  const asked = page.waitForRequest("**/v1/accounts/me/contexts");
  await page.route("**/v1/accounts/me/contexts", () => {});
  await page.goto("/inicio");
  await asked;
  await expect(page.getByRole("status")).toHaveText("Cargando…");
  await compare(page, "cargando-app", { halfway: true });
});

for (const [name, { at, api }] of Object.entries({ inicio: INICIO, ficha: FICHA, documento: DOCUMENTO, firmar: FIRMAR })) {
  test(`${name} when it does not load`, async ({ page }) => {
    await inside(page, "familia");
    await page.route(api, (route) => route.fulfill({ status: 500, contentType: "application/problem+json", body: JSON.stringify({ code: "internal", status: 500 }) }));
    await page.goto(at);
    await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
    await compare(page, `sin-cargar-${name}`);
    await page.unroute(api);
    await page.getByRole("button", { name: "Volver a cargar" }).click();
    await expect(page.getByRole("button", { name: "Volver a cargar" })).toHaveCount(0);
  });
}

for (const [name, { at }] of Object.entries({ inicio: INICIO, ficha: FICHA, documentos: DOCUMENTOS, documento: DOCUMENTO, familia: FAMILIA })) {
  test(`without a connection, ${name} says so where it is seen`, async ({ page, context }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await inside(page, "familia");
    await page.goto(at);
    await settle(page);
    // The hour of the day is not the same in two runs.
    const notice = page.getByText(/Sin conexión\. Esto es lo que había a las \d\d:\d\d\./);
    await context.setOffline(true);
    await expect(notice).toBeInViewport({ ratio: 1 });
    const bar = await page.getByRole("navigation").last().boundingBox();
    const box = await notice.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page).toHaveScreenshot(`sin-conexion-${name}-390.png`, { mask: [notice] });
    await noViolations(page);
    await context.setOffline(false);
    await expect(notice).toHaveCount(0);
  });
}

test("16 · one's own record when nobody can act", async ({ page }) => {
  await inside(page, "titular", SOFIA_PRIETO);
  await page.route("**/v1/family/me/record", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...(await answer.json()), authorizations: [] } });
  });
  await page.goto("/familia/yo");
  await expect(page.getByText("Nadie puede actuar por ti en la app.")).toBeVisible();
  await compare(page, "16-titular-sin-nadie", { whole: true });
});
