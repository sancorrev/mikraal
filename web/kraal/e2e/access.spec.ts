import { expect, test, type Page } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, recordRequests, simulate, waiting } from "./helpers";

const heading = (name: string) => ({ level: 1, name }) as const;

test("without a session there is only the way in, and it comes back to the same page", async ({ page }) => {
  await simulate(page, { scenario: "signed-out" });
  await page.goto("/solicitudes/documentos");
  await expect(page.getByRole("heading", heading("La web del kraal"))).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Entrar" }).press("Enter");
  await expect(page).toHaveURL(/\/solicitudes\/documentos$/);
  await expect(waiting(page, "Lucía Herrero")).toBeVisible();
});

test("a family's account is told where its things are, and nothing else", async ({ page }) => {
  await simulate(page, { scenario: "family-account" });
  await page.goto("/");
  await expect(page.getByRole("heading", heading("Esta web es para el kraal"))).toBeVisible();
  await expect(page.getByText("Tus gestiones están en la app.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Brezo|Marta/);
  await expect(page.getByRole("button")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Parar la animación" })).toBeVisible();
});

test("when the session ends in the middle, what was loaded leaves the screen", async ({ page }) => {
  await open(page, "inscripciones");
  await simulate(page, { scenario: "session-ended" });
  await waiting(page, "Hugo Sáez Lobo").click();
  await expect(page.getByRole("heading", heading("Tu sesión se ha cerrado"))).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Hugo|Nora|Brezo|Marta/);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Hugo Sáez Lobo" })).toBeVisible();
});

test("two hours without touching it take the data away without asking the server, which would count as use", async ({ page }) => {
  await page.clock.install();
  await open(page, "inscripciones");
  const count = recordRequests(page);
  await page.clock.runFor("01:59:00");
  await expect(waiting(page, "Hugo Sáez Lobo")).toBeVisible();
  await page.clock.runFor("00:02:00");
  await expect(page.getByRole("heading", heading("¿Sigues ahí?"))).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Hugo|Brezo|Marta/);
  expect(count(/\/v1\//)).toBe(0);
});

test("closing the session empties the other tabs too", async ({ page, context }) => {
  await open(page, "inscripciones");
  const other = await context.newPage();
  await open(other, "documentos");
  await page.getByRole("button", { name: /Tu sesión/ }).press("Enter");
  await page.getByRole("button", { name: "Cerrar sesión" }).press("Enter");
  for (const tab of [page, other]) {
    await expect(tab.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(tab.locator("body")).not.toContainText(/Hugo|Lucía|Brezo|Marta/);
  }
});

test("if closing it fails, it is said, and pressing again tries again", async ({ page }) => {
  await open(page, "inscripciones");
  let times = 0;
  await page.route("**/v1/session", (route) =>
    route.request().method() === "DELETE" && times++ === 0
      ? route.fulfill({ status: 503, contentType: "application/problem+json", body: '{"status":503,"code":"unavailable"}' })
      : route.continue(),
  );
  await page.getByRole("button", { name: /Tu sesión/ }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
});

test("with several groups, the menu changes from one to another", async ({ page }) => {
  await simulate(page, { scenario: "several-groups" });
  await open(page, "inscripciones");
  await page.getByRole("button", { name: /Cambiar de grupo/ }).click();
  await page.getByRole("button", { name: "Drago 77" }).click();
  await expect(page.getByRole("button", { name: /Drago 77.*Cambiar de grupo/ })).toBeVisible();
});

test("on a phone, the account opens inside the menu", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "inscripciones");
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("dialog", { name: "Menú" }).getByRole("button", { name: /Tu sesión/ }).click();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Cerrar en todos los dispositivos" }).click();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
});

/** As somebody who works in two groups and has not said with which: the invented server starts with one of them. */
async function forgetGroup(page: Page) {
  let chosen = false;
  await page.route("**/v1/session/context", (route) => {
    chosen = true;
    return route.continue();
  });
  await page.route("**/v1/accounts/me/contexts", async (route) => {
    if (chosen) return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), activeGroupId: null } });
  });
}

test("with several groups and none chosen, it asks which one before showing anything", async ({ page }) => {
  await simulate(page, { scenario: "several-groups" });
  await forgetGroup(page);
  await page.goto("/");
  await expect(page.getByRole("heading", heading("¿Con qué grupo vas a trabajar?"))).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Drago 77" }).click();
  await expect(page.getByRole("button", { name: /Drago 77.*Cambiar de grupo/ })).toBeVisible();
});

const DOORS = [
  ["entrar", "signed-out", "Entrar", "/"],
  ["entrada-fallida", "signed-out", "Entrar", "/entrando?error=sign-in-failed"],
  ["sesion-caducada", "session-ended", "Entrar", "/"],
  ["no-es-del-kraal", "family-account", "Cerrar sesión", "/"],
  ["falta-segundo-paso", "no-second-factor", "Cerrar sesión", "/"],
  ["elegir-grupo", "several-groups", "Drago 77", "/"],
] as const;
for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [name, scenario, action, path] of DOORS) {
    test(`${name} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await simulate(page, { scenario });
      if (name === "elegir-grupo") await forgetGroup(page);
      for (const [size, width] of [["escritorio", 1440], ["360", 360]] as const) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await expect(page.getByRole("button", { name: action })).toBeVisible();
        await expectNoAxeProblems(page);
        await expectNoSidewaysScroll(page);
        await expect(page).toHaveScreenshot(`${name}-${size}-${theme}.png`);
        await enlargeText(page);
        await expectNoSidewaysScroll(page);
      }
    });
  }
}
