import { expect, test, type Page } from "@playwright/test";
import {
  ANA,
  codeAtProvider,
  IRENE,
  keptInBrowser,
  MARTA,
  moveClock,
  NOTHING_KEPT,
  openAs,
  passwordAtProvider,
  resetClock,
  SESSION_COOKIE,
  signIn,
} from "./helpers";

// Package 02 in the kraal web, against the real backend and Keycloak of the local environment.

test.afterEach(resetClock);

const LISTS = { Inscripciones: "submitted", "Lista de espera": "waitlisted" } as const;
/**
 * Goes to another list and waits for its answer: with a request still on its way, moving the clock again would count
 * it as used later, or not at all.
 */
async function visit(page: Page, name: keyof typeof LISTS) {
  const answered = page.waitForResponse((r) => r.url().endsWith(`/v1/kraal/enrollments?status=${LISTS[name]}`));
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  expect((await answered).status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}
const heading = (name: string) => ({ level: 1, name }) as const;
/** If the server's cleaning passes just before, it no longer knows there was a session and only offers to sign in. */
const OVER = /^(Tu sesión se ha cerrado|La web del kraal)$/;
const isOver = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1, name: OVER })).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Brezo|Irene|Marta|Tropa/);
};

test("signing in asks for the password and the code, and comes back to where it was", async ({ page, context }) => {
  const answers: string[] = [];
  page.on("response", async (r) => {
    if (r.url().startsWith("http://localhost:3001/v1/")) answers.push(JSON.stringify(await r.allHeaders()) + (await r.text().catch(() => "")));
  });
  await page.goto("/solicitudes/documentos");
  await expect(page.getByRole("heading", heading("La web del kraal"))).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Entrar" }).click();
  await passwordAtProvider(page, MARTA);
  await codeAtProvider(page);
  await expect(page).toHaveURL("http://localhost:3001/solicitudes/documentos");
  await expect(page.getByRole("heading", heading("Documentos"))).toBeVisible();
  await expect(page.getByText("Marta Gil Serrano")).toBeVisible();

  const cookie = (await context.cookies("http://localhost:3001")).find(({ name }) => name === SESSION_COOKIE);
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
  // No token of the provider reaches the browser: they all start like this.
  expect(answers.length).toBeGreaterThan(3);
  expect(answers.join("\n")).not.toContain("eyJ");
});

test("a family's account does not get in, and is told nothing else", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar" }).click();
  await passwordAtProvider(page, ANA);
  await expect(page.getByRole("heading", heading("Esta web es para el kraal"))).toBeVisible();
  await expect(page.getByText("Tus gestiones están en la app.")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/Brezo|Lucía|Ana/);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
});

test("after two hours without use it is over: nothing stays on screen, and signing in comes back to the same page", async ({ page }) => {
  await openAs(page, IRENE, "/solicitudes/lista-de-espera");
  await expect(page.getByRole("heading", heading("Lista de espera"))).toBeVisible();
  await moveClock(119);
  await visit(page, "Inscripciones");
  await moveClock(119 + 122);
  await page.getByRole("link", { name: /^Lista de espera/ }).click();
  await isOver(page);
  await resetClock();
  await signIn(page, IRENE);
  await expect(page).toHaveURL(/\/solicitudes\/lista-de-espera$/);
});

test("ten hours after signing in it is over, however much it is used", async ({ page }) => {
  await openAs(page, IRENE, "/solicitudes/inscripciones");
  await expect(page.getByRole("link", { name: /^Lista de espera/ })).toBeVisible();
  for (const [turn, minutes] of [100, 200, 300, 400, 500, 595].entries()) {
    await moveClock(minutes);
    await visit(page, turn % 2 === 0 ? "Lista de espera" : "Inscripciones");
  }
  await moveClock(602);
  await page.reload();
  await isOver(page);
});

test("closing the session here empties every tab of the browser", async ({ page, context }) => {
  await openAs(page, MARTA, "/solicitudes/documentos");
  const other = await context.newPage();
  await other.goto("/solicitudes/documentos");
  await expect(other.getByRole("heading", heading("Documentos"))).toBeVisible();
  await page.getByRole("button", { name: /Tu sesión/ }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  for (const tab of [page, other]) {
    await expect(tab.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(tab.locator("body")).not.toContainText(/Brezo|Marta/);
  }
  // It is closed at the provider too: it asks for everything again.
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator("input[name=password]")).toBeVisible();
});

test("closing it on every device also closes it in another browser", async ({ page, browser }) => {
  const elsewhere = await (await browser.newContext()).newPage();
  await openAs(elsewhere, MARTA, "/solicitudes/documentos");
  await openAs(page, MARTA, "/solicitudes/documentos");
  await page.getByRole("button", { name: /Tu sesión/ }).click();
  await page.getByRole("button", { name: "Cerrar en todos los dispositivos" }).click();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await elsewhere.getByRole("link", { name: "Solicitudes" }).first().click();
  await isOver(elsewhere);
  await elsewhere.context().close();
});
