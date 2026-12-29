import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  ANA,
  fillDetails,
  groupId,
  JAVIER,
  moveClock,
  newPerson,
  PROVIDER,
  readableStorage,
  resetClock,
  SESSION_COOKIE,
  signInAtProvider,
  signUpAtProvider,
} from "./helpers";
import { linkOf } from "../../e2e-support/group";

// Package 02 with D8: the app against the real backend, Keycloak and Mailpit of the local environment.

const CHILD = { name: "Nora", surnames: "Vidal Inventada" };
const next = (page: Page) => page.getByRole("button", { name: "Seguir" }).click();

/**
 * Every answer of the app's domain, to check that no token ever reaches the browser. If the page is left while an answer
 * arrives, Chromium may never give its body: its headers count all the same, and that operation has to have been read
 * whole some other time.
 */
function recordAnswers(page: Page) {
  const answers: { operation: string; headers: Promise<string>; body: Promise<string>; read: boolean }[] = [];
  const addresses: string[] = [];
  page.on("request", (r) => addresses.push(r.url()));
  page.on("response", (r) => {
    if (!r.url().includes("localhost:3000/v1/")) return;
    const answer = {
      operation: `${r.request().method()} ${new URL(r.url()).pathname}`,
      headers: r.allHeaders().then((h) => JSON.stringify(h)),
      body: r.text().catch(() => ""),
      read: false,
    };
    answer.body.then(() => (answer.read = true));
    answers.push(answer);
  });
  return {
    all: async () => {
      const operations = [...new Set(answers.map((a) => a.operation))].sort();
      await expect.poll(() => operations.filter((o) => !answers.some((a) => a.operation === o && a.read))).toEqual([]);
      const headers = await Promise.all(answers.map((a) => a.headers));
      const bodies = await Promise.all(answers.filter((a) => a.read).map((a) => a.body));
      return [...headers, ...bodies].join("\n");
    },
    addresses,
  };
}

async function nothingPersonal(page: Page, personal: string[], { draft }: { draft: boolean }) {
  const kept = await readableStorage(page);
  for (const p of personal) {
    expect(kept.plain).not.toContain(p);
    expect(kept.cachedText).not.toContain(p);
  }
  expect(kept.plain).not.toContain(SESSION_COOKIE);
  expect(kept.cached.every((p) => p === "/" || p === "/manifest.webmanifest" || /^\/(_next\/static|brand|icons)\//.test(p))).toBe(true);
  const stores = Object.entries(kept.databases).filter(([, rows]) => (rows as unknown[]).length);
  expect(stores.map(([name]) => name)).toEqual(draft ? ["mikraal/drafts"] : []);
  const cookies = await page.context().cookies("http://localhost:3000");
  for (const c of cookies.filter((c) => c.name.startsWith("__Host-"))) expect(c).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
}

/** From 07 to 09, with the child's name written. */
async function applyUpToTheName(page: Page) {
  await page.getByRole("link", { name: "Pedir plaza" }).click();
  await page.waitForURL("**/solicitud/para-quien");
  await next(page);
  await page.waitForURL("**/solicitud/nombre");
  await page.getByLabel("Nombre", { exact: true }).fill(CHILD.name);
  await page.getByLabel("Apellidos").fill(CHILD.surnames);
}

test.afterEach(() => resetClock());

test("a new person: account, closing the app halfway, their details, group, application sent and out", async ({ page, context }) => {
  const record = recordAnswers(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  const { email, password } = await signUpAtProvider(page);
  await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  await expect(page.getByRole("button", { name: "Marca las dos casillas" })).toBeDisabled();

  // Closed at 05 and opened again: the same step.
  await page.goto("about:blank");
  await page.goto("/");
  await fillDetails(page);
  await expect(page).toHaveURL(/\/buscar-grupo$/);
  await nothingPersonal(page, [email, "Carla", "Molina Inventada", password], { draft: false });

  await page.getByLabel("Nombre o municipio").fill("brezo");
  await page.getByRole("link", { name: /Brezo/ }).first().click();
  await page.waitForURL("**/grupos/*");
  await applyUpToTheName(page);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  await expect(page.getByText("Carla Molina Inventada")).toBeVisible();
  await page.getByRole("button", { name: "Decir qué eres de Nora" }).click();
  await page.getByRole("radio", { name: "Madre" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL("**/solicitud/tutores");
  await nothingPersonal(page, [email, "Carla", CHILD.surnames], { draft: true });
  await next(page);
  await page.waitForURL("**/solicitud/revisar");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await page.waitForURL("**/solicitud/enviada");
  await expect(page.getByRole("heading", { name: "Solicitud en marcha" })).toBeVisible();
  // On a reload, 14 asks the server.
  await page.reload();
  await expect(page.getByText("Nora", { exact: false }).first()).toBeVisible();
  await nothingPersonal(page, [email, "Carla", CHILD.name, CHILD.surnames], { draft: false });

  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await page.getByRole("link", { name: /Cerrar sesión/ }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page.getByRole("button", { name: "Crear cuenta" })).toBeVisible();
  expect((await context.cookies("http://localhost:3000")).filter((c) => c.name.startsWith("__Host-"))).toEqual([]);

  // No token in any answer or address, and no personal data in the addresses of the app.
  expect(await record.all()).not.toMatch(/eyJ[\w-]+\.|access_token|refresh_token|id_token/);
  const own = record.addresses.filter((a) => a.startsWith("http://localhost:3000"));
  for (const a of own) expect(a).not.toMatch(/eyJ|token|example\.com|Nora|Carla/);
});

test("arriving by a group's page, it is kept while signing up, even closing the app halfway", async ({ page }) => {
  const other = await page.context().browser()!.newContext({ baseURL: "http://localhost:3000" });
  const ana = await other.newPage();
  await ana.goto("/");
  await ana.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await signInAtProvider(ana, ANA);
  await expect(ana).toHaveURL(/\/inicio$/);
  const brezo = await groupId(ana, "brezo");
  await other.close();

  await page.goto(`/grupos/${brezo}`);
  await expect(page).toHaveURL(/\/entrar\?volver=/);
  await expect(page.getByText("Para seguir tienes que entrar con tu cuenta", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Crear una cuenta" }).click();
  await expect(page).toHaveURL(PROVIDER);
  // Closed at the provider's page and opened again from the start.
  await page.goto("about:blank");
  await page.goto("/");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await signUpAtProvider(page);
  await fillDetails(page);
  await expect(page).toHaveURL(new RegExp(`/grupos/${brezo}$`));
  await expect(page.getByRole("link", { name: "Pedir plaza" })).toBeVisible();
});

test("the link a group gives opens its page after signing up, and a place can be asked for although it is not in the search", async ({ page }) => {
  // Drago only shows through its link, which is what its QR carries.
  const link = await linkOf("Drago 77");
  await page.goto(link);
  await expect(page).toHaveURL(/\/entrar\?volver=/);
  await expect(page.getByText("Drago")).toHaveCount(0);
  await page.getByRole("button", { name: "Crear una cuenta" }).click();
  await signUpAtProvider(page);
  await fillDetails(page);
  await expect(page).toHaveURL(link);
  await expect(page.getByRole("heading", { name: /Drago 77/ })).toBeVisible();
  await page.getByRole("link", { name: "Pedir plaza" }).click();
  await expect(page).toHaveURL(/\/solicitud\/para-quien$/);
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page).toHaveURL(/\/solicitud\/nombre$/);
  await page.goto(`${link.slice(0, -4)}AAAA`);
  await expect(page.getByText("Este enlace ya no vale. Pide al grupo uno nuevo.")).toBeVisible();
});

test("arriving by an invitation's link, it is kept while signing in, even closing the app halfway", async ({ page }) => {
  const invitation = "/invitaciones/01900000-0000-7000-8000-000000000001";
  await page.goto(invitation);
  await expect(page).toHaveURL(/\/entrar\?volver=/);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(PROVIDER);
  await page.goto("about:blank");
  await page.goto("/");
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await signInAtProvider(page, ANA);
  await expect(page).toHaveURL(new RegExp(`${invitation}$`));
});

test("signing in and out: out means the provider asks for the password again", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await signInAtProvider(page, ANA);
  await expect(page).toHaveURL(/\/inicio$/);
  // Opening the app again goes straight in.
  await page.goto("/");
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole("heading", { name: "Hola, Ana" })).toBeVisible();
  await nothingPersonal(page, [ANA, "Ana", "Campos", "Lucía", "Mario"], { draft: false });

  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await page.getByRole("link", { name: /Cerrar sesión/ }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ya tengo cuenta" })).toBeVisible();
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/entrar\?volver=%2Finicio$/);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(PROVIDER);
  await expect(page.locator("input[name=password]")).toBeVisible();
});

test("the session expires halfway through an application: a clear message, and the draft is still there", async ({ page }) => {
  const { email, password } = await newPerson(page);
  await page.getByLabel("Nombre o municipio").fill("brezo");
  await page.getByRole("link", { name: /Brezo/ }).first().click();
  await applyUpToTheName(page);

  // A session lasts 30 days.
  await moveClock(31 * 24 * 60);
  // /entrar asks where the person is. The clock goes back only after its answer: before, the session would be valid again.
  const asked = page.waitForResponse((r) => new URL(r.url()).pathname === "/v1/session");
  await next(page);
  await expect(page).toHaveURL(/\/entrar\?motivo=sesion/);
  expect((await (await asked).json()).stage).toBe("anonymous");
  await expect(page.getByText("Tu sesión se ha cerrado. Entra otra vez para seguir donde estabas.")).toBeVisible();
  await resetClock();
  await page.getByRole("button", { name: "Entrar" }).click();
  // The provider's own session may still be open: then it comes straight back.
  await page.waitForURL((u) => PROVIDER.test(u.href) || u.pathname.startsWith("/solicitud/"));
  if (PROVIDER.test(page.url())) await signInAtProvider(page, email, password);
  await expect(page).toHaveURL(/\/solicitud\/nombre$/);
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(CHILD.name);
  await expect(page.getByLabel("Apellidos")).toHaveValue(CHILD.surnames);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
});

test("closed from another device: it says so, and whoever signs in next on this one does not see the draft", async ({ page, browser }) => {
  const { email, password } = await newPerson(page);
  await page.getByLabel("Nombre o municipio").fill("brezo");
  await page.getByRole("link", { name: /Brezo/ }).first().click();
  await applyUpToTheName(page);

  const other = await browser.newContext({ baseURL: "http://localhost:3000" });
  const tablet = await other.newPage();
  await tablet.goto("/entrar");
  await tablet.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(tablet, email, password);
  await expect(tablet).toHaveURL(/\/inicio$/);
  await tablet.getByRole("link", { name: "Familia", exact: true }).click();
  await tablet.getByRole("link", { name: /Cerrar sesión/ }).click();
  await tablet.getByRole("radio", { name: /En todos/ }).click();
  await tablet.getByRole("button", { name: "Cerrar todas las sesiones" }).click();
  await expect(tablet.getByRole("button", { name: "Ya tengo cuenta" })).toBeVisible();
  await other.close();

  await page.reload();
  await expect(page).toHaveURL(/\/entrar\?motivo=sesion/);
  await expect(page.getByText("Tu sesión se ha cerrado", { exact: false })).toBeVisible();
  const kept = await readableStorage(page);
  expect(JSON.stringify(kept.databases)).toContain(CHILD.surnames);

  // Javier, on the same device.
  await page.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(page, JAVIER);
  await expect(page).toHaveURL(/\/inicio$/);
  await expect.poll(async () => JSON.stringify((await readableStorage(page)).databases)).not.toContain(CHILD.surnames);
  await expect(page.getByRole("heading", { name: "Hola, Javier" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Seguir con la solicitud" })).toHaveCount(0);
});

test("a way back nobody started, or to another site, opens nothing", async ({ page }) => {
  await page.goto("/v1/session/callback?state=made-up&code=made-up");
  await expect(page).toHaveURL(/\/entrar\?motivo=fallo$/);
  await expect(page.getByText("No hemos podido abrir tu sesión. Inténtalo otra vez.")).toBeVisible();

  await page.goto("/entrar?volver=//evil.example.com");
  await page.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(page, ANA);
  await expect(page).toHaveURL("http://localhost:3000/inicio");
});

test("the browser's back button does not trap the person at the provider", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await expect(page).toHaveURL(PROVIDER);
  await page.goBack();
  await expect(page).toHaveURL("http://localhost:3000/");
  await page.getByRole("button", { name: "Ya tengo cuenta" }).click();
  await expect(page).toHaveURL(PROVIDER);
});

test("the invented data and the pretend provider are not in this build, and the old addresses lead to /entrar", async ({ page }) => {
  expect((await page.request.get("/simulador")).status()).toBe(404);
  expect((await page.request.get("/simulador/proveedor")).status()).toBe(404);
  expect((await page.request.get("/galeria")).status()).toBe(404);
  expect((await page.request.post("/fake/v1/session/sign-in", { data: {} })).status()).toBe(404);
  // Nor in what the browser downloads.
  const sent = join(__dirname, "../.next-real/static");
  const code = readdirSync(sent, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".js"));
  expect(code.length).toBeGreaterThan(0);
  expect(code.filter((f) => readFileSync(join(sent, f), "utf8").match(/Proveedor de mentira|Datos de prueba|Componentes de la base/))).toEqual([]);
  expect((await page.request.get("/fake/v1/access/state")).status()).toBe(404);
  for (const path of ["/crear-cuenta", "/crear-cuenta/codigo", "/recuperar"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.locator("input[type=password]")).toHaveCount(0);
  }
});

test("/entrar and «Tus datos» have no accessibility violations", async ({ page }) => {
  const check = async () => {
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  };
  await page.goto("/entrar?motivo=sesion");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await check();
  await page.getByRole("button", { name: "Crear una cuenta" }).click();
  await signUpAtProvider(page);
  await expect(page.getByRole("checkbox", { name: "Tengo 18 años o más" })).toBeVisible();
  await check();
});
