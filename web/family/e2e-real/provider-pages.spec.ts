import { expect, test } from "@playwright/test";
import { choosePassword, CONFIRM, lastEmail, newEmail, newPassword, SEED_PASSWORD } from "./helpers";
import { APP, checkPage, complaints, fromTheApp, fromTheKraal, REALM } from "./provider-helpers";

// How mikraal's pages in Keycloak look, page by page: 02 to 04 of docs/diseno/app/pantallas and those without a drawing.

test.use({ deviceScaleFactor: 2 });

/** The one of the drawings. Nobody opens its emails, so it is always an account to be confirmed. */
const CARLA = "carla.molina@example.com";
let wrong: string[];
test.beforeEach(({ page }) => {
  wrong = complaints(page);
});
test.afterEach(() => expect(wrong).toEqual([]));

test("02: signing in, and what it says when it cannot be", async ({ page }) => {
  await fromTheApp(page, "Entrar");
  await page.getByLabel("Correo").fill(CARLA);
  await page.getByLabel("Contraseña", { exact: true }).fill("botas con barro");
  await checkPage(page, "02-iniciar-sesion");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText("El correo o la contraseña no son correctos.");
  await checkPage(page, "02-iniciar-sesion-fallo");
});

test("03 and 04: signing up with an email", async ({ page }) => {
  await fromTheApp(page, "Crear una cuenta");
  await page.getByLabel("Correo").fill(CARLA);
  await checkPage(page, "03-crear-cuenta");
  await page.getByLabel("Correo").fill("");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("alert")).toContainText("Escribe tu correo.");
  await checkPage(page, "03-crear-cuenta-fallo");
  await page.getByLabel("Correo").fill(CARLA);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Te hemos escrito" })).toBeVisible();
  await checkPage(page, "04-te-hemos-escrito");
});

test("the same from the kraal's web", async ({ page }) => {
  await fromTheKraal(page, "sign-up");
  await checkPage(page, "03-crear-cuenta-kraal");
});

test("recovering the password", async ({ page }) => {
  await fromTheApp(page, "Entrar");
  await page.getByRole("link", { name: "He olvidado la contraseña" }).click();
  await page.getByLabel("Correo").fill(CARLA);
  await checkPage(page, "recuperar");
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByText("Si hay una cuenta con ese correo")).toBeVisible();
  await checkPage(page, "recuperar-enviado");
});

test("the link, in another browser: confirming, choosing the password, done and already used", async ({ page, browser }) => {
  // Always as long, so that the pages that say it always look the same.
  const email = newEmail();
  const other = await browser.newContext({ baseURL: APP });
  const computer = await other.newPage();
  await fromTheApp(computer, "Crear una cuenta");
  await computer.getByLabel("Correo").fill(email);
  await computer.getByRole("button", { name: "Crear cuenta" }).click();
  const { link } = await lastEmail(computer, email, CONFIRM);
  await other.close();

  const sameText = () =>
    page.evaluate(
      ([from, to]) => {
        const texts = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) texts.currentNode.textContent = texts.currentNode.textContent!.replace(from!, to!);
      },
      [email, CARLA],
    );
  await page.goto(link);
  await expect(page.getByText("Has abierto el enlace en un navegador distinto", { exact: false })).toContainText(email);
  await sameText();
  await checkPage(page, "enlace-otro-navegador");
  await page.getByRole("link", { name: "Confirmar y seguir" }).click();
  await expect(page.getByText(email)).toBeVisible();
  await sameText();
  await checkPage(page, "elegir-contrasena");
  await page.getByLabel("Contraseña", { exact: true }).fill("corta");
  await page.getByLabel("Escríbela otra vez").fill("corta");
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page.getByRole("alert")).toContainText("Tiene que tener al menos 12 caracteres.");
  await sameText();
  await checkPage(page, "elegir-contrasena-fallo");
  await choosePassword(page, newPassword());
  await expect(page.getByText("Ya puedes entrar con tu correo", { exact: false })).toBeVisible();
  await checkPage(page, "cuenta-lista");
  await page.goto(link);
  await expect(page.getByText("Tu correo ya estaba confirmado.", { exact: false })).toBeVisible();
  await checkPage(page, "enlace-ya-usado");
});

test("the second step of the kraal", async ({ page }) => {
  await fromTheKraal(page);
  await page.getByLabel("Correo").fill("marta.gil@example.com");
  await page.getByLabel("Contraseña", { exact: true }).fill(SEED_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByLabel("Código de seis cifras")).toBeVisible();
  await checkPage(page, "codigo");
  await page.getByLabel("Código de seis cifras").fill("000000");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText("Ese código no es el correcto.");
  await checkPage(page, "codigo-fallo");
});

test("an attempt that is no longer, a link that is no good and closing the session", async ({ page }) => {
  await page.goto(`${REALM}/login-actions/authenticate?client_id=mikraal-app`);
  await expect(page.getByRole("heading", { name: "No podemos seguir" })).toBeVisible();
  await checkPage(page, "no-podemos-seguir");
  await page.goto(`${REALM}/protocol/openid-connect/logout?client_id=mikraal-app`);
  await checkPage(page, "cerrar-sesion");
  await fromTheApp(page, "Entrar");
  await page.getByLabel("Correo").fill(CARLA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  // A page of this attempt that is not the one it is at.
  const elsewhere = new URL(page.url());
  elsewhere.searchParams.set("execution", "00000000-0000-0000-0000-000000000000");
  await page.goto(elsewhere.href);
  await expect(page.getByRole("heading", { name: "Esta página ha caducado" })).toBeVisible();
  await checkPage(page, "pagina-caducada");
});
