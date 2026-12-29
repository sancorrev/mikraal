import { expect, test, type Page } from "@playwright/test";
import { cutTexts } from "../e2e/screen-checks";
import { choosePassword, CONFIRM, fillDetails, lastEmail, newEmail, newPassword, newPerson, NOTICE, RECOVER, SEED_PASSWORD, signInAtProvider } from "./helpers";
import { BACK_AT_THE_KRAAL, code, complaints, fromTheApp, fromTheKraal, REALM, standInForTheKraal } from "./provider-helpers";

// Package 02, S31: signing up, signing in and recovering in mikraal's pages of Keycloak, as a person would.

let leave: () => Promise<unknown>;
test.beforeAll(async () => {
  leave = await standInForTheKraal();
});
test.afterAll(() => leave());

const sent = (page: Page) => page.getByRole("heading", { name: "Te hemos escrito" });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function signOut(page: Page) {
  await page.context().clearCookies();
}

test("signing up with an email that has an account: the same page, and its owner is told how to get in", async ({ page }) => {
  const { email, password } = await newPerson(page);
  await signOut(page);
  await fromTheApp(page, "Crear una cuenta");
  await field(page, "Correo").fill(email);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(sent(page)).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("ya tien", { exact: false })).toHaveCount(0);

  const notice = await lastEmail(page, email, NOTICE);
  expect(notice.text).toContain("He olvidado la contraseña");
  await page.goto(notice.link);
  await page.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(page, email, password);
  await expect(page).toHaveURL(/localhost:3000\//);
});

test("04: reloading stays, another email too soon says how long is left, and the address can be corrected", async ({ page }) => {
  const mistake = newEmail();
  const right = newEmail();
  await fromTheApp(page, "Crear una cuenta");
  await field(page, "Correo").fill(mistake);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(sent(page)).toBeVisible();
  await expect(page.getByText(/^Otro correo en 0:4\d$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar otro correo" })).toBeHidden();
  await page.reload();
  await expect(sent(page)).toBeVisible();

  // The server decides, whatever the page's clock says.
  await page.evaluate(() => (document.getElementById("again")!.hidden = false));
  await page.locator("#again").evaluate((b: HTMLButtonElement) => b.click());
  await expect(page.getByRole("status")).toContainText(/Espera \d+ segundos/);

  await page.getByRole("button", { name: "Cambiar correo" }).click();
  await expect(field(page, "Correo")).toHaveValue(mistake);
  await field(page, "Correo").fill(right);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText(right)).toBeVisible();
  await page.goto((await lastEmail(page, right, CONFIRM)).link);
  await choosePassword(page, newPassword());
  await fillDetails(page);
});

test("the link opened in another tab: the first one goes on by itself", async ({ page, context }) => {
  const email = newEmail();
  await fromTheApp(page, "Crear una cuenta");
  await field(page, "Correo").fill(email);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(sent(page)).toBeVisible();
  const tab = await context.newPage();
  await tab.goto((await lastEmail(tab, email, CONFIRM)).link);
  await choosePassword(tab, newPassword());
  await expect(tab).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  await expect(page).toHaveURL(/^http:\/\/localhost:3000\//, { timeout: 15_000 });
});

test("recovering: the same with and without an account, and the new password is the one that works", async ({ page }) => {
  const { email, password } = await newPerson(page);
  await signOut(page);
  const ask = async (address: string) => {
    await fromTheApp(page, "Entrar");
    await page.getByRole("link", { name: "He olvidado la contraseña" }).click();
    await field(page, "Correo").fill(address);
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(sent(page)).toBeVisible();
    return page.locator("main").innerText();
  };
  expect(await ask(newEmail())).toBe(await ask(email));
  const another = newPassword();
  const { link } = await lastEmail(page, email, RECOVER);
  await page.goto(link);
  await choosePassword(page, another);
  await expect(page).toHaveURL(/^http:\/\/localhost:3000\//);

  await signOut(page);
  await page.goto(link);
  await expect(page.getByText("Este enlace ha caducado o ya se ha usado", { exact: false })).toBeVisible();
  await fromTheApp(page, "Entrar");
  await signInAtProvider(page, email, password);
  await expect(page.getByRole("alert")).toContainText("no son correctos");
  await signInAtProvider(page, email, another);
  await expect(page).toHaveURL(/^http:\/\/localhost:3000\//);
});

test("too many attempts: not even the good password, with the same words", async ({ page }) => {
  const { email, password } = await newPerson(page);
  await signOut(page);
  await fromTheApp(page, "Entrar");
  for (let i = 0; i < 11; i++) {
    await signInAtProvider(page, email, `wrong-${i}`);
    await expect(page.getByRole("alert")).toBeVisible();
  }
  const words = await page.getByRole("alert").innerText();
  await signInAtProvider(page, email, password);
  await expect(page.getByRole("alert")).toHaveText(words);
  expect(words).toContain("espera unos minutos");
});

test("from the kraal: password, code and back to its web; the next time, the password again", async ({ page }) => {
  await fromTheKraal(page);
  await signInAtProvider(page, "irene.molina@example.com");
  await field(page, "Código de seis cifras").fill(code());
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(BACK_AT_THE_KRAAL);
  await fromTheKraal(page);
  await expect(page.getByText("irene.molina@example.com")).toBeVisible();
  await expect(field(page, "Contraseña")).toBeVisible();
});

test("password managers, pasting and showing the password", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:8180" });
  await fromTheApp(page, "Entrar");
  await expect(field(page, "Correo")).toHaveAttribute("autocomplete", "username");
  await expect(field(page, "Correo")).toHaveAttribute("inputmode", "email");
  const password = field(page, "Contraseña");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await page.evaluate(() => navigator.clipboard.writeText("una frase pegada"));
  await password.focus();
  await page.keyboard.press("ControlOrMeta+V");
  await expect(password).toHaveValue("una frase pegada");
  const show = page.getByRole("button", { name: "Mostrar la contraseña" });
  await show.click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(show).toHaveAttribute("aria-pressed", "true");
});

test("with the keyboard only, the focus is always seen and an error takes it to its field", async ({ page }) => {
  await fromTheApp(page, "Entrar");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const visited: string[] = [];
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      document.getAnimations().forEach((a) => a.finish());
      const e = document.activeElement as HTMLElement;
      const frame = e.closest(".ui-field") ?? e;
      // As in the app: a field turns lila, everything else gets a ring.
      const lila = getComputedStyle(frame).backgroundColor === "rgb(207, 196, 255)";
      const seen = getComputedStyle(e).outlineStyle !== "none" || lila;
      return { name: e.getAttribute("aria-label") ?? e.getAttribute("name") ?? e.textContent!.trim(), seen };
    });
    expect(at.seen, at.name).toBe(true);
    visited.push(at.name);
  }
  expect(visited).toEqual(["Volver", "username", "password", "Mostrar la contraseña", "He olvidado la contraseña", "Entrar", "Crear una cuenta"]);
  await field(page, "Correo").fill(newEmail());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  const invalid = page.locator("[aria-invalid=true]").first();
  await expect(invalid).toBeFocused();
  const described = await invalid.getAttribute("aria-describedby");
  await expect(page.locator(`[id="${described!.split(" ").at(-1)}"]`)).toContainText("no son correctos");
});

test("in Catalan, Valencian and Basque nothing is cut either", async ({ page }) => {
  const wrong = complaints(page);
  await fromTheApp(page, "Entrar");
  const url = new URL(page.url());
  for (const [locales, word] of [
    ["ca-ES es-ES", "Contrasenya"],
    ["ca-ES-valencia ca-ES es-ES", "Contrasenya"],
    ["eu-ES es-ES", "Pasahitza"],
  ] as const) {
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 740 });
      url.searchParams.set("ui_locales", locales);
      await page.goto(url.href);
      await expect(page.getByLabel(word, { exact: true })).toBeVisible();
      expect(await cutTexts(page)).toEqual([]);
    }
  }
  expect(wrong).toEqual([]);
});

test("adding a second factor from the provider has mikraal's page too", async ({ page }) => {
  const wrong = complaints(page);
  await newPerson(page);
  const params = new URLSearchParams({
    client_id: "mikraal-app", response_type: "code", scope: "openid", redirect_uri: "http://localhost:3000/v1/session/callback",
    state: "s", nonce: "n", code_challenge: "E".repeat(43), code_challenge_method: "S256", kc_action: "CONFIGURE_TOTP",
  });
  await page.goto(`${REALM}/protocol/openid-connect/auth?${params}`);
  await expect(page.getByLabel("Código de seis cifras")).toBeVisible();
  await expect(page.getByRole("img", { name: "Código QR" })).toBeVisible();
  expect(await cutTexts(page)).toEqual([]);
  expect(wrong).toEqual([]);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("signing up, asking for another email, choosing the password and signing in", async ({ page }) => {
    const email = newEmail();
    const password = newPassword();
    await fromTheKraal(page, "sign-up");
    await field(page, "Correo").fill(email);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(sent(page)).toBeVisible();
    await page.getByRole("button", { name: "Enviar otro correo" }).click();
    await expect(page.getByRole("status")).toContainText("Espera");
    await page.goto((await lastEmail(page, email, CONFIRM)).link);
    await expect(page.getByRole("button", { name: "Mostrar la contraseña" })).toHaveCount(0);
    await choosePassword(page, password);
    await expect(page).toHaveURL(BACK_AT_THE_KRAAL);
    await fromTheKraal(page);
    await field(page, "Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(BACK_AT_THE_KRAAL);
  });
});

test("the emails, as they arrive", async ({ page }) => {
  const { email } = await newPerson(page);
  await signOut(page);
  await fromTheApp(page, "Crear una cuenta");
  await field(page, "Correo").fill(email);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await signOut(page);
  await fromTheApp(page, "Entrar");
  await page.getByRole("link", { name: "He olvidado la contraseña" }).click();
  await field(page, "Correo").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  // Outside the provider, whose content security policy is not that of an email.
  await page.goto("about:blank");
  for (const [subject, name] of [[CONFIRM, "verificar"], [NOTICE, "ya-tienes-cuenta"], [RECOVER, "recuperar"]] as const) {
    const { html, link } = await lastEmail(page, email, subject);
    // Every time another: the text it is shown as, always the same.
    await page.setContent(html.replaceAll(link.replaceAll("&", "&amp;"), "https://example.com/enlace"));
    await expect.soft(page).toHaveScreenshot(`correo-${name}.png`, { fullPage: true });
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(390);
  }
});
