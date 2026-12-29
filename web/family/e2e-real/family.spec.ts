import { expect, test, type Page } from "@playwright/test";
import { invitedHolder, invitedMother, newFamily } from "../../e2e-support/group";
import { lastEmail, moveClock, readableStorage, resetClock, signInAtProvider } from "./helpers";

// Packages 02 and 03: Familia, the sessions, the invitations, the active group and one's own record, against the real
// backend and the real provider. Each test makes up its own people, so the seed can be in any state.

/** From wherever the app asked to sign in. */
async function signIn(page: Page, email: string) {
  await page.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(page, email);
}

async function enter(page: Page, email: string) {
  await page.goto("/entrar");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/inicio$/);
}

async function nothingKept(page: Page, personal: string[]) {
  const kept = await readableStorage(page);
  for (const p of personal) {
    expect(kept.plain).not.toContain(p);
    expect(kept.cachedText).not.toContain(p);
    expect(page.url()).not.toContain(encodeURIComponent(p));
    expect(await page.title()).not.toContain(p);
  }
  expect(Object.values(kept.databases).flat()).toEqual([]);
}

test.beforeAll(() => resetClock());
test.afterEach(() => resetClock());

test("an invitation, from the link of its email and without a session: signing in comes back to it, and accepting joins the group", async ({ page }) => {
  const { email, surnames, child, invitation } = await invitedMother("Brezo 214", "Abril");
  const { link, text } = await lastEmail(page, email, "Invitación a mikraal");
  expect(text).not.toContain(child);
  await page.goto(link);
  await expect(page).toHaveURL(/^http:\/\/localhost:3000\//);
  await expect(page).toHaveURL(/\/entrar\?volver=/);
  // Before knowing who it is, nothing of the invitation is told.
  await expect(page.getByText(/Brezo|Abril/)).toHaveCount(0);
  await signIn(page, email);
  await expect(page).toHaveURL(new RegExp(`/invitaciones/${invitation}$`));
  await expect(page.getByText(`${child} ${surnames}`)).toBeVisible();
  await page.getByRole("button", { name: "Unirme a Brezo 214" }).dblclick();
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Abril Tropa \d de \d documentos al día/ })).toBeVisible();
  await nothingKept(page, [email, surnames, child]);
  // Opened again, it no longer works.
  await page.goto(`/invitaciones/${invitation}`);
  await expect(page.getByRole("heading", { name: "Esta invitación ya se usó" })).toBeVisible();
});

test("«No son mis hijos»: joins nobody and the invitation stops working", async ({ page }) => {
  const { email, invitation, child } = await invitedMother("Brezo 214", "Bruna");
  await enter(page, email);
  await page.getByRole("link", { name: "Ver la invitación" }).click();
  await page.getByRole("link", { name: "No son mis hijos" }).click();
  await page.getByRole("button", { name: "Avisar a la secretaría" }).dblclick();
  await expect(page.getByRole("heading", { name: "Gracias por avisar" })).toBeVisible();
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page.getByText("Aún no estás en ningún grupo")).toBeVisible();
  await expect(page.getByText(child)).toHaveCount(0);
  await page.goto(`/invitaciones/${invitation}`);
  await expect(page.getByRole("heading", { name: "Esta invitación ya se usó" })).toBeVisible();
});

test("somebody else's invitation: only that it is for another email, and it still waits for whom it is", async ({ page, browser }) => {
  const theirs = await invitedMother("Brezo 214", "Clara");
  const other = await newFamily("Duna");
  await enter(page, other.email);
  for (const place of ["", "/rechazar"]) {
    await page.goto(`/invitaciones/${theirs.invitation}${place}`);
    await expect(page.getByRole("heading", { name: "Esta invitación es para otro correo" })).toBeVisible();
    const said = await page.locator("main").innerText();
    for (const hidden of [theirs.email, theirs.surnames, theirs.child, "Brezo"]) expect(said).not.toContain(hidden);
  }
  const context = await browser.newContext();
  const owner = await context.newPage();
  await enter(owner, theirs.email);
  await expect(owner.getByRole("link", { name: "Ver la invitación" })).toBeVisible();
  await context.close();
});

test("an expired invitation: how to get another one, and nothing of whom it was for", async ({ page }) => {
  const { email, invitation, child } = await invitedMother("Brezo 214", "Dalia");
  await moveClock(15 * 24 * 60);
  await page.goto(`/invitaciones/${invitation}`);
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "Esta invitación ha caducado" })).toBeVisible();
  await expect(page.getByText(child)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Unirme/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page.getByText("Aún no estás en ningún grupo")).toBeVisible();
});

test("in two groups: changing leaves nothing of the previous one", async ({ page }) => {
  const family = await newFamily("Elna");
  const { invitation } = await invitedMother("Drago 77", "Fiona", family);
  await enter(page, family.email);
  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await page.getByRole("link", { name: /Drago 77 Para unirte como familia de Fiona/ }).click();
  await expect(page).toHaveURL(new RegExp(`/invitaciones/${invitation}$`));
  await page.getByRole("button", { name: "Unirme a Drago 77" }).click();
  // Joining opens the new one.
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Fiona/ })).toBeVisible();
  await expect(page.getByText("Elna")).toHaveCount(0);

  await page.getByRole("link", { name: /^Drago 77 Cambiar/ }).click();
  await page.getByRole("button", { name: /Brezo 214/ }).click();
  await expect(page.getByRole("link", { name: /^Elna/ })).toBeVisible();
  await expect(page.getByText(/Fiona|Drago/)).toHaveCount(0);
  await page.getByRole("link", { name: "Inicio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hola, Madre" })).toBeVisible();
  await expect(page.getByText(/Fiona|Drago/)).toHaveCount(0);
  // The session's, not the screen's.
  await page.goto("/familia");
  await expect(page.getByRole("link", { name: /^Elna/ })).toBeVisible();
  await nothingKept(page, [family.email, family.surnames, "Elna", "Fiona"]);
});

test("signing out: here, the other device goes on; everywhere, neither does", async ({ page, browser }) => {
  const family = await newFamily("Gala");
  const context = await browser.newContext();
  const tablet = await context.newPage();
  await enter(page, family.email);
  await enter(tablet, family.email);

  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await page.getByRole("link", { name: /Cerrar sesión/ }).click();
  await expect(page.getByRole("radio", { name: /Solo aquí/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Cerrar sesión" }).dblclick();
  await expect(page.getByRole("button", { name: "Ya tengo cuenta" })).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Gala")).toHaveCount(0);
  await tablet.goto("/familia");
  await expect(tablet.getByRole("link", { name: /^Gala/ })).toBeVisible();

  await enter(page, family.email);
  await tablet.getByRole("link", { name: /Seguridad/ }).click();
  await tablet.getByRole("link", { name: "Cerrar sesión" }).click();
  await tablet.getByRole("radio", { name: /En todos/ }).click();
  await tablet.getByRole("button", { name: "Cerrar todas las sesiones" }).click();
  await expect(tablet.getByRole("button", { name: "Ya tengo cuenta" })).toBeVisible();
  await page.goto("/familia");
  await expect(page).toHaveURL(/\/entrar\?motivo=sesion/);
  await nothingKept(tablet, [family.email, family.surnames, "Gala"]);
  await context.close();
});

test("my details: the language at once, the rest with «Guardar», and all of it is there on another device", async ({ page, browser }) => {
  const family = await newFamily("Helia");
  await enter(page, family.email);
  await page.getByRole("link", { name: "Familia", exact: true }).click();
  await page.getByRole("link", { name: /Tus datos e idioma/ }).click();
  await expect(page.getByText(family.email)).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().endsWith("/v1/accounts/me"));
  await page.getByRole("radio", { name: "Català" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-locale", "ca-ES");
  expect((await saved).status()).toBe(200);
  await page.getByRole("radio", { name: "Castellano" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-locale", "es-ES");
  await page.getByLabel("Nombre").fill("Madre Nueva");
  await page.getByLabel("Móvil").fill("+34 600 000 000");
  await page.getByRole("button", { name: "Guardar" }).dblclick();
  await expect(page.getByRole("link", { name: new RegExp(`Madre Nueva ${family.surnames} · Castellano`) })).toBeVisible();
  await nothingKept(page, [family.email, family.surnames, "600 000 000"]);

  const context = await browser.newContext();
  const tablet = await context.newPage();
  await enter(tablet, family.email);
  await tablet.goto("/familia/mis-datos");
  await expect(tablet.getByLabel("Nombre")).toHaveValue("Madre Nueva");
  await expect(tablet.getByLabel("Móvil")).toHaveValue("+34 600 000 000");
  await context.close();
});

test("a holder accepts, sees her record and confirms who can act for her, without touching what is not shown", async ({ page }) => {
  const holder = await invitedHolder("Irati");
  await enter(page, holder.email);
  await page.getByRole("link", { name: "Ver la invitación" }).click();
  await expect(page.getByText("Podrás llevar tu propia ficha")).toBeVisible();
  await page.getByRole("button", { name: "Unirme a Brezo 214" }).click();
  await expect(page.getByText("Madre · Sin confirmar")).toBeVisible();
  await expect(page.getByRole("link", { name: "Mi ficha" })).toBeVisible();
  await page.getByRole("link", { name: "Revisar y confirmar" }).click();
  await page.getByRole("switch", { name: "Pagar" }).click();
  await page.getByRole("button", { name: "Confirmar" }).dblclick();
  await expect(page.getByText(/Madre · Confirmado el/)).toBeVisible();
  await expect(page.getByText("No puede pagar")).toBeVisible();
  const [mother] = await holder.authorizations();
  expect([...mother!.rights].sort()).toEqual(["documents", "notices", "pickup", "sign", "view"]);
  expect(mother!.confirmedAt).toBeTruthy();

  await page.getByRole("link", { name: "Ver tus documentos" }).click();
  await expect(page.getByRole("heading", { name: "Tus documentos" })).toBeVisible();
  await page.getByRole("link", { name: /Tarjeta sanitaria/ }).first().click();
  await expect(page.getByRole("heading", { name: "Tarjeta sanitaria" })).toBeVisible();
  await expect(page.getByText("Tú y quien puede ver tu ficha")).toBeVisible();
  await nothingKept(page, [holder.email, holder.surnames, "Irati"]);
});
