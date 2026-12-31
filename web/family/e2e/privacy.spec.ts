import { expect, test, type Page } from "@playwright/test";
import type { AccountDeletionPreview, DataExport, LegalText, Privacy, RightsRequest } from "../lib/privacy/types";
import { recordRequests } from "./account-helpers";
import { problemsWith } from "./contract";
import { call, groupAnswers, inside, leaveAt, MARIO, noViolations, NORA, PRIVACY, REQUEST, SOFIA_PRIETO, writtenDown } from "./inside-helpers";

// 43 to 48: the family's data, leaving the group and deleting the account. The people are invented.

const NOW = "2026-11-05T19:30:00+01:00";
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const radio = (page: Page, name: string | RegExp) => page.getByRole("radio", { name });
const requests = async (page: Page) => (await call<{ requests: RightsRequest[] }>(page, "GET", "/v1/family/rights-requests")).requests;

test.use({ locale: "es-ES", timezoneId: "Europe/Madrid" });
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(NOW)));

test("the invented answers are as the contract says", async ({ page }) => {
  await inside(page, "privacidad");
  for (const family of ["privacidad", "privacidad-sin-permiso", "privacidad-peticion", "privacidad-peticion-otro", "privacidad-aceptada", "privacidad-rechazada", "privacidad-terminada", "privacidad-copia-preparando", "privacidad-copia-incompleta", "privacidad-copia-caducada"] as const) {
    await call(page, "POST", "/v1/dev/family", { family });
    await page.goto(PRIVACY);
    await expect(title(page, "Tus datos y privacidad")).toBeVisible();
    expect(problemsWith("Privacy", await call<Privacy>(page, "GET", "/v1/family/privacy"))).toEqual([]);
    for (const r of await requests(page)) expect(problemsWith("FamilyRightsRequest", r)).toEqual([]);
    for (const e of (await call<{ exports: DataExport[] }>(page, "GET", "/v1/family/data-exports")).exports) expect(problemsWith("DataExport", e)).toEqual([]);
    expect(problemsWith("AccountDeletionPreview", await call<AccountDeletionPreview>(page, "GET", "/v1/accounts/me/deletion"))).toEqual([]);
  }
  for (const which of ["notice", "privacy", "cookies"]) expect(problemsWith("LegalText", await call<LegalText>(page, "GET", `/v1/legal-texts/${which}`))).toEqual([]);
});

test.describe("your data and privacy", () => {
  test("from Familia to each thing, and back", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto("/familia");
    await link(page, /^Tus datos y privacidad/).click();
    await expect(title(page, "Tus datos y privacidad")).toBeVisible();
    for (const [name, where] of [
      [/^Llevarte una copia/, "Llévate una copia de tus datos"], [/^Cuánto tiempo/, "Cuánto tiempo se guarda cada cosa"],
      [/^Privacidad/, "Política de privacidad"], [/^Aviso legal/, "Aviso legal"], [/^Cookies/, "Cookies"], [/^Darse de baja/, "¿Quién se da de baja?"], [/^Eliminar tu cuenta/, "Eliminar tu cuenta"],
    ] as const) {
      await link(page, name).click();
      await expect(title(page, where)).toBeVisible();
      await link(page, "Volver a Tus datos y privacidad").click();
      await expect(title(page, "Tus datos y privacidad")).toBeVisible();
    }
    await link(page, "Volver a Familia").click();
    await expect(page).toHaveURL(/\/familia$/);
  });

  test("with several people it asks whose; with one, it goes straight there", async ({ page }) => {
    await inside(page, "privacidad");
    for (const [name, end] of [[/^Corregir un dato/, "/datos/cambiar"], [/^Lo que has autorizado/, "/documentos"], [/^Quién ha visto/, "/salud/quien-la-ve"]] as const) {
      await page.goto(PRIVACY);
      await link(page, name).click();
      await link(page, /Mario/).click();
      await expect(page).toHaveURL(new RegExp(`/familia/${MARIO}${end}$`));
    }
    await call(page, "POST", "/v1/dev/family", { family: "titular" });
    await page.goto(PRIVACY);
    await link(page, /^Lo que has autorizado/).click();
    await expect(page).toHaveURL(/\/familia\/yo\/documentos$/);
  });

  test("if the requests do not load, everything else is there all the same", async ({ page }) => {
    await inside(page, "privacidad-peticion");
    await page.route("**/v1/family/rights-requests", (route) => route.abort());
    await page.goto(PRIVACY);
    await expect(page.getByText("No han cargado tus peticiones")).toBeVisible();
    await expect(link(page, /^Llevarte una copia/)).toBeVisible();
    await page.unroute("**/v1/family/rights-requests");
    await button(page, "Volver a cargar").click();
    await expect(link(page, /Has pedido la baja de Nora/)).toBeVisible();
  });

  test("without a group there is only what is the account's", async ({ page }) => {
    await inside(page, "sin-grupo");
    await page.goto(PRIVACY);
    await expect(link(page, /^Eliminar tu cuenta/)).toBeVisible();
    await expect(link(page, /^Aviso legal/)).toBeVisible();
    await expect(link(page, /^(Llevarte|Darse de baja|Corregir)/)).toHaveCount(0);
  });

  test("the privacy text can be read before having an account", async ({ page }) => {
    await page.goto("/privacidad");
    await expect(title(page, "Política de privacidad")).toBeVisible();
    await expect(page.getByText(/^BORRADOR/)).toBeVisible();
    await noViolations(page);
  });
});

test.describe("the copy", () => {
  test("is prepared, says when it is ready on its own, and is downloaded", async ({ page }) => {
    await inside(page, "privacidad");
    const asked = recordRequests(page);
    await page.goto(`${PRIVACY}/copia`);
    await radio(page, "Solo Mario").click();
    await button(page, "Preparar la copia").click();
    await expect(page.getByText("Estamos preparando la copia")).toBeVisible();
    await expect(button(page, /^Preparando/)).toBeVisible();
    const ready = button(page, /^Descargar la copia\s*Solo Mario · 18\sMB/);
    // The screen looks again without anybody touching it.
    await expect(async () => {
      await page.clock.runFor(4100);
      await expect(ready).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 15_000 });
    const saved = page.waitForEvent("download");
    await ready.click();
    expect((await saved).suggestedFilename()).toBe("Copia de mis datos.zip");
    expect(asked.filter((r) => r.url.endsWith("/data-exports") && r.body.includes(MARIO))).toHaveLength(1);
    expect(JSON.stringify(await writtenDown(page))).not.toMatch(/Mario|Nora/);
  });

  test("says what happened with each answer that is not a copy", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto(`${PRIVACY}/copia`);
    const answer = (status: number, code: string) =>
      page.route("**/v1/family/data-exports", (route) => (route.request().method() === "POST" ? route.fulfill({ status, contentType: "application/problem+json", body: JSON.stringify({ status, code }) }) : route.continue()));
    await answer(429, "too-many-requests");
    await button(page, "Preparar la copia").click();
    await expect(page.getByText("Has pedido muchas copias hoy.", { exact: false })).toBeVisible();
    await call(page, "POST", "/v1/dev/family", { family: "privacidad-copia-lista" });
    await page.reload();
    await page.route("**/v1/family/data-exports/*/content", (route) => route.fulfill({ status: 409, contentType: "application/problem+json", body: JSON.stringify({ status: 409, code: "data-export-expired" }) }));
    await button(page, /^Descargar la copia/).click();
    await expect(page.getByText("Esa copia ya no se puede descargar.", { exact: false })).toBeVisible();
  });
});

test.describe("leaving the group", () => {
  test("nothing is marked at the start; it says what each thing means, and it can be taken back", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto(PRIVACY);
    await link(page, /^Darse de baja del grupo/).click();
    await link(page, /Nora/).click();
    await expect(radio(page, /./).and(page.locator('[aria-checked="true"]'))).toHaveCount(0);
    await expect(button(page, "Elige qué quieres pedir")).toBeVisible();
    await radio(page, /borrar los datos/).click();
    await expect(page.getByText("Sergio también verá la petición en la app.")).toBeVisible();
    await expect(page.getByText(/^Las firmas se guardan 5\srondas y los pagos 6\saños/)).toBeVisible();
    await expect(link(page, "Llévate antes una copia")).toBeVisible();
    await radio(page, /^Darse de baja\s*Nora/).click();
    await expect(page.getByText(/no se pueden recuperar/)).toHaveCount(0);
    await button(page, "Pedir la baja de Nora").click();
    await expect(title(page, "Petición enviada")).toBeVisible();
    await noViolations(page);
    await button(page, "Volver a tus datos").click();
    await link(page, /Has pedido la baja de Nora/).click();
    await button(page, "Retirar la petición").click();
    await expect(page.getByText("Retirada", { exact: true })).toBeVisible();
    await expect(page.getByText("Se retiró el jueves 5 de noviembre. No ha cambiado nada.")).toBeVisible();
    await page.goto(PRIVACY);
    await expect(link(page, /Aviso legal/)).toBeVisible();
    await expect(link(page, /Has pedido/)).toHaveCount(0);
  });

  test("trying again after a cut sends the same request", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto(leaveAt(NORA));
    await radio(page, /^Darse de baja\s*Nora/).click();
    const ids: string[] = [];
    let cut = true;
    await page.route("**/v1/family/rights-requests", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      ids.push(route.request().postDataJSON().id);
      if (!cut) return route.continue();
      cut = false;
      await route.fetch();
      return route.abort();
    });
    await button(page, "Pedir la baja de Nora").click();
    await expect(page.locator("main").getByRole("alert").first()).toBeVisible();
    await button(page, "Pedir la baja de Nora").click();
    await expect(title(page, "Petición enviada")).toBeVisible();
    expect(new Set(ids).size).toBe(1);
    expect(await requests(page)).toHaveLength(1);
  });

  test("what the group answers is there, also when it answers meanwhile", async ({ page }) => {
    await inside(page, "privacidad-peticion");
    await page.goto(`${PRIVACY}/peticion/${REQUEST}`);
    await expect(button(page, "Retirar la petición")).toBeVisible();
    await groupAnswers(page, { reject: "Nos hace falta hablarlo." });
    await button(page, "Retirar la petición").click();
    await expect(page.getByText("El grupo ya ha contestado. Mira qué ha dicho.")).toBeVisible();
    await expect(page.getByText("Nos hace falta hablarlo.")).toBeVisible();
    await link(page, "Volver a pedirlo").click();
    await expect(title(page, "¿Qué quieres pedir?")).toBeVisible();
  });

  test("whoever cannot ask is told who can, and cannot by the address either", async ({ page }) => {
    await inside(page, "privacidad-sin-permiso");
    await page.goto(leaveAt(MARIO));
    await expect(page).toHaveURL(/\/baja$/);
    await expect(page.getByText("Solo lo puede pedir Sergio")).toBeVisible();
    await expect(link(page, /Mario/)).toHaveCount(0);
  });

  test("with one already open, it leads to that one", async ({ page }) => {
    await inside(page, "privacidad-peticion");
    await page.goto(leaveAt(NORA));
    await expect(page).toHaveURL(new RegExp(`/peticion/${REQUEST}$`));
    await expect(title(page, "Baja de Nora")).toBeVisible();
  });

  test("a holder is spoken to, not about", async ({ page }) => {
    await inside(page, "titular", SOFIA_PRIETO);
    await page.goto(`${PRIVACY}/baja`);
    await radio(page, /^Darse de baja\s*Dejas/).click();
    await button(page, "Pedir mi baja").click();
    await expect(page.getByText("Todavía no ha cambiado nada: sigues en el grupo.")).toBeVisible();
    await expect(page.getByText(/Sofía/)).toHaveCount(0);
  });

  test("somebody else's is not there", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto(`${PRIVACY}/peticion/${REQUEST}`);
    await expect(page.getByText("Esta petición ya no está disponible.")).toBeVisible();
    await page.goto(leaveAt(REQUEST));
    await expect(page.getByText("En este grupo no llevas la ficha de nadie.")).toBeVisible();
  });
});

test.describe("deleting the account", () => {
  const signInAgain = async (page: Page) => {
    const { email } = await call<{ email: string }>(page, "GET", "/v1/access/state");
    await button(page, "Continuar").click();
    await page.getByLabel("Correo").fill(email);
    await button(page, "Seguir").click();
    await expect(title(page, "¿Eliminamos tu cuenta?")).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    return email;
  };

  test("asks to sign in again, says which account it is, and nothing is left", async ({ page }) => {
    await inside(page, "privacidad-unico-tutor");
    await page.goto(`${PRIVACY}/eliminar`);
    await expect(page.getByText("Nadie más responde por Mario")).toBeVisible();
    await expect(link(page, "Pedir la baja de Mario")).toHaveAttribute("href", leaveAt(MARIO));
    const email = await signInAgain(page);
    await button(page, "Eliminar mi cuenta").click();
    await expect(title(page, "Tu cuenta ya no existe")).toBeVisible();
    await noViolations(page);
    expect(JSON.stringify(await writtenDown(page))).not.toContain(email);
    await page.goto("/familia");
    await expect(page).not.toHaveURL(/\/familia$/);
  });

  test("whoever signed in a while ago is sent to sign in, and nothing is deleted meanwhile", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto(`${PRIVACY}/eliminar/confirmar`);
    await page.route("**/v1/accounts/me/deletion", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 403, contentType: "application/problem+json", body: JSON.stringify({ status: 403, code: "sign-in-again-required" }) }) : route.continue()));
    await button(page, "Eliminar mi cuenta").click();
    await expect(page.getByText("Hace rato que entraste. Entra otra vez para eliminarla.")).toBeVisible();
    await button(page, "Entrar otra vez").click();
    await expect(page).toHaveURL(/\/simulador\/proveedor/);
    await page.goto("/familia");
    await expect(page.getByText("Nora").first()).toBeVisible();
  });

  test("it can be kept", async ({ page }) => {
    await inside(page, "privacidad");
    await page.goto(`${PRIVACY}/eliminar/confirmar`);
    await link(page, "No, me la quedo").click();
    await expect(page).toHaveURL(/\/familia$/);
  });
});

test("without a connection it says so, and nothing can be asked for", async ({ page, context }) => {
  await inside(page, "privacidad");
  await page.goto(leaveAt(NORA));
  await radio(page, /^Darse de baja\s*Nora/).click();
  await context.setOffline(true);
  await expect(button(page, "Pedir la baja de Nora")).toBeDisabled();
  await context.setOffline(false);
  await expect(button(page, "Pedir la baja de Nora")).toBeEnabled();
});
