import { expect, test, type Page } from "@playwright/test";
import { setScenario } from "./account-helpers";
import { CARLA, SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { call, healthPlace, inside, MARIO, NORA, SOFIA, SOFIA_PRIETO, writtenDown } from "./inside-helpers";

// Package 07, 27 to 29 of docs/diseno/app/propuestas. The people and what is written about them are invented.

const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const answer = (page: Page, question: string | RegExp, value: "Sí" | "No") => page.getByRole("radiogroup", { name: question }).getByRole("radio", { name: value }).click();
const record = (page: Page, whose = NORA) => call<{ approved?: unknown; pendingChange?: { id: string; submitted: { [k: string]: { answer: string; items?: { dose?: string }[] } } } }>(page, "GET", `/v1/family/children/${whose}/health`);
const sends = (page: Page) => {
  const ids: string[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().endsWith("/health/change-requests") && ids.push((r.postDataJSON() as { id: string }).id));
  return ids;
};

/** The first time, from the empty record to the summary, with recognisable words. */
async function fillIn(page: Page, words = "Zarzamora") {
  await page.goto(healthPlace(NORA));
  await page.getByRole("link", { name: "Rellenar la ficha" }).click();
  await answer(page, "¿Nora tiene alergias?", "Sí");
  await page.getByLabel("A qué").fill(`${words} alergia`);
  await page.getByLabel(/Qué hacer/).fill(`${words} hacer`);
  await press(page, "Seguir");
  await answer(page, "¿Nora toma medicación?", "Sí");
  await page.getByLabel("Nombre").fill(`${words} medicina`);
  await answer(page, "¿La lleva encima?", "No");
  await press(page, "Seguir");
  await answer(page, "¿Nora sigue alguna dieta?", "No");
  await press(page, "Seguir");
  await press(page, "Dejar sin contestar");
  await answer(page, /¿Hay algo más/, "Sí");
  await page.getByLabel("Qué conviene saber").fill(`${words} saber`);
  await press(page, "Seguir");
  await answer(page, "¿Sabe nadar?", "Sí");
  await press(page, "Seguir");
  await page.getByRole("listitem").filter({ hasText: "Carla" }).getByLabel("Teléfono").fill("600 987 001");
  await page.getByRole("listitem").filter({ hasText: "Sergio" }).getByLabel("Teléfono").fill("600 987 002");
  await press(page, "Seguir");
  await expect(title(page, "Esto es lo que envías")).toBeVisible();
}

/** Changing the dose, up to the summary. */
async function changeDose(page: Page, dose = "2 pastillas") {
  await page.goto(healthPlace(NORA));
  await page.getByRole("link", { name: /^Enviar (un|otro) cambio$/ }).click();
  await page.getByRole("checkbox", { name: /Medicación/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByLabel(/Dosis/).fill(dose);
  await press(page, "Seguir");
  await expect(title(page, "Esto es lo que cambia")).toBeVisible();
}

test("the first time every question is asked, and what is left without an answer is not a «no»", async ({ page }) => {
  await inside(page, "familia");
  await fillIn(page);
  await expect(page.getByRole("region").or(page.locator("section")).filter({ hasText: "Enfermedades o lesiones" }).first()).toContainText("Sin contestar");
  await press(page, "Firmar y enviar");
  await expect(title(page, "Enviado")).toBeFocused();
  await expect(page.getByText("Lo revisará la coordinación de Tropa. Te avisaremos.")).toBeVisible();
  const { pendingChange } = await record(page);
  expect(pendingChange!.submitted).toMatchObject({ allergies: { answer: "yes" }, diet: { answer: "no" }, conditions: { answer: "unanswered" } });
  await press(page, "Ver la ficha");
  await expect(page.getByRole("heading", { name: "Hay un cambio sin revisar" })).toBeVisible();
  // Back does not lead to the form again.
  expect(new URL(page.url()).pathname).toBe(healthPlace(NORA));
});

test("nothing comes chosen and nothing can go on without an answer", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`${healthPlace(NORA)}/rellenar`);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Elige una respuesta" })).toBeDisabled();
  await answer(page, "¿Nora tiene alergias?", "No");
  await expect(page.getByText("No tiene alergias")).toBeVisible();
  await press(page, "Seguir");
  await answer(page, "¿Nora toma medicación?", "Sí");
  await expect(page.getByRole("button", { name: "Escribe el nombre" })).toBeDisabled();
  await page.getByLabel("Nombre").fill("Inventada");
  await expect(page.getByRole("button", { name: "Di si la lleva encima" })).toBeDisabled();
  // Only with the keyboard: the arrows move and the space chooses.
  await page.getByRole("radiogroup", { name: "¿La lleva encima?" }).getByRole("radio", { name: "Sí" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Seguir" })).toBeEnabled();
});

test("to change something, only that is asked, and everything else travels as it was", async ({ page }) => {
  await inside(page, "salud-rellenada");
  const ids = sends(page);
  await changeDose(page);
  await expect(page.locator("dl > div")).toHaveText(["Antes1 pastilla", "Ahora2 pastillas"]);
  await expect(page.getByText("Todo lo demás sigue igual.")).toBeVisible();
  // A double press sends one.
  await page.getByRole("button", { name: "Firmar y enviar" }).dblclick();
  await expect(title(page, "Enviado")).toBeVisible();
  expect(ids).toHaveLength(1);
  const { approved, pendingChange } = await record(page);
  const before = (approved as { content: Record<string, unknown> }).content;
  const { medication, ...rest } = pendingChange!.submitted;
  expect(medication!.items![0]!.dose).toBe("2 pastillas");
  expect(before).toMatchObject(rest);
});

test("without marking anything there is nothing to change, and going through it without writing sends nothing", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(`${healthPlace(NORA)}/rellenar`);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Marca lo que ha cambiado" })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Dieta/ }).click();
  await press(page, "Cambiar 1 cosa");
  await press(page, "Seguir");
  await expect(page.getByText("No has cambiado nada.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Firmar y enviar" })).toHaveCount(0);
});

test("the order of who is called is changed with buttons, and the keyboard stays with the person", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(`${healthPlace(NORA)}/rellenar`);
  await page.getByRole("checkbox", { name: /A quién llamar/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByRole("button", { name: "Subir a Sergio Vidal Peña" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Bajar a Sergio Vidal Peña" })).toBeFocused();
  await expect(page.getByText("Sergio Vidal Peña: ahora es la número 1.")).toBeAttached();
  await press(page, "Quitar a Carla Molina Ruiz");
  await press(page, "Añadir a otra persona");
  await expect(page.getByRole("button", { name: "Falta un nombre" })).toBeDisabled();
  await page.getByLabel("Nombre y apellidos").fill("Abuela Inventada");
  await page.getByLabel("Teléfono").last().fill("600 000 009");
  await press(page, "Seguir");
  await expect(page.locator("dl > div").last()).toContainText("1. Sergio Vidal Peña · Padre · 600 000 001");
  await expect(page.locator("dl > div").last()).toContainText("2. Abuela Inventada · 600 000 009");
});

test("leaving with something written warns first, from the cross and from the phone's «back»", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(healthPlace(NORA));
  await page.getByRole("link", { name: "Rellenar la ficha" }).click();
  await answer(page, "¿Nora tiene alergias?", "Sí");
  await page.getByLabel("A qué").fill("Zarzamora");
  await press(page, "Cerrar");
  await expect(title(page, "¿Sales sin enviarlo?")).toBeFocused();
  await expect(page.getByText("Se perderá lo que has escrito.")).toBeVisible();
  await press(page, "Seguir escribiendo");
  await expect(page.getByLabel("A qué")).toHaveValue("Zarzamora");
  await press(page, "Seguir");
  await expect(title(page, "¿Nora toma medicación?")).toBeVisible();
  await page.goBack();
  await expect(title(page, "¿Nora tiene alergias?")).toBeVisible();
  await page.goBack();
  await expect(title(page, "¿Sales sin enviarlo?")).toBeVisible();
  await press(page, "Salir y perderlo");
  await page.waitForURL(`**${healthPlace(NORA)}`);
  await page.getByRole("link", { name: "Rellenar la ficha" }).click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("without having written anything, the cross just leaves", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(healthPlace(NORA));
  await page.getByRole("link", { name: "Enviar un cambio" }).click();
  await press(page, "Cerrar");
  await page.waitForURL(`**${healthPlace(NORA)}`);
});

test("closing the page with something written makes the browser ask", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`${healthPlace(NORA)}/rellenar`);
  await answer(page, "¿Nora tiene alergias?", "No");
  const asked = page.waitForEvent("dialog");
  const reload = page.reload().catch(() => undefined);
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.accept();
  await reload;
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("a cut connection keeps what was written, and trying again sends the same one", async ({ page }) => {
  await inside(page, "salud-rellenada");
  const ids = sends(page);
  await changeDose(page);
  // It arrives, and its answer is lost.
  await page.route("**/health/change-requests", async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await press(page, "Firmar y enviar");
  await expect(title(page, "Falta por enviar")).toBeVisible();
  await expect(page.getByText("Se ha cortado la conexión")).toBeVisible();
  await expect(page.locator("dl > div").last()).toHaveText("Ahora2 pastillas");
  await page.unroute("**/health/change-requests");
  await press(page, "Volver a intentarlo");
  await expect(title(page, "Enviado")).toBeVisible();
  const { pendingChange } = await record(page);
  expect(new Set(ids)).toEqual(new Set([pendingChange!.id]));
});

test("without a connection it says so and does not send", async ({ page, context }) => {
  await inside(page, "salud-rellenada");
  const ids = sends(page);
  await changeDose(page);
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Puedes seguir escribiendo, pero para enviarlo hace falta internet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Firmar y enviar" })).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Firmar y enviar" })).toBeEnabled();
  expect(ids).toEqual([]);
});

test("if another guardian changed it meanwhile, nothing is sent and theirs is not lost", async ({ page }) => {
  await inside(page, "salud-rellenada");
  const ids = sends(page);
  await changeDose(page);
  const now = await call<{ approved: { content: object }; declaration: { version: string; language: string; wording: string; sha256: string; text?: string } }>(page, "GET", `/v1/family/children/${NORA}/health`);
  const { text: _, ...declaration } = now.declaration;
  await call(page, "POST", `/v1/family/children/${NORA}/health/change-requests`, { id: "0193f1a0-0000-7000-a000-000000000999", content: { ...now.approved.content, diet: { answer: "no" } }, declaration });
  await press(page, "Firmar y enviar");
  await expect(page.getByText(/otra persona ha cambiado la ficha y no se ha enviado nada/)).toBeVisible();
  expect(ids).toEqual([]);
  // What there is now, with both things.
  await expect(page.getByText("No sigue ninguna")).toBeVisible();
  await expect(page.getByText("2 pastillas")).toBeVisible();
  await press(page, "Firmar y enviar");
  await expect(title(page, "Enviado")).toBeVisible();
  expect((await record(page)).pendingChange!.submitted).toMatchObject({ diet: { answer: "no" }, medication: { items: [{ dose: "2 pastillas" }] } });
});

test("if the declaration changed, it has to be read again and nothing was sent", async ({ page }) => {
  await inside(page, "salud-rellenada");
  const ids = sends(page);
  await changeDose(page);
  await page.route(`**${"/v1/family/children/"}${NORA}/health`, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: { ...json, declaration: { ...json.declaration, version: "BORRADOR-2", sha256: "c3".repeat(32), text: "Un texto nuevo de muestra." } } });
  });
  await press(page, "Firmar y enviar");
  await expect(page.getByText(/El grupo ha cambiado este texto y no se ha firmado nada/)).toBeVisible();
  await expect(page.getByText("Un texto nuevo de muestra.")).toBeVisible();
  expect(ids).toEqual([]);
});

test("a change under review stands over what is approved, and another one starts from it", async ({ page }) => {
  await inside(page, "salud-en-revision");
  await page.goto(healthPlace(NORA));
  await expect(page.getByText("Se envió el jue 5 nov. Lo tiene la coordinación de Tropa, que ya puede verlo.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lo aprobado" })).toBeVisible();
  await page.getByRole("link", { name: "Ver el cambio" }).click();
  await expect(title(page, "El cambio enviado")).toBeVisible();
  await expect(page.locator("dl > div")).toHaveText(["Antes1 pastilla", "Ahora2 pastillas", "AntesSin contestar", "AhoraLe cuesta dormirse la primera noche fuera de casa."]);
  await page.getByRole("link", { name: "Enviar otro cambio" }).click();
  await page.getByRole("checkbox", { name: /Dieta/ }).click();
  await press(page, "Cambiar 1 cosa");
  await answer(page, "¿Nora sigue alguna dieta?", "No");
  await press(page, "Seguir");
  await expect(page.locator("dl > div").filter({ hasText: "2 pastillas" })).toBeVisible();
});

test("what the group changed when reviewing it is told, with its message", async ({ page }) => {
  await inside(page, "salud-ajustada");
  await page.goto(healthPlace(NORA));
  const card = page.locator("section").filter({ hasText: "El grupo ha cambiado" });
  await expect(card).toContainText("¿La lleva encima?");
  await expect(card.locator("dl > div")).toHaveText(["Se envióNo", "Ha quedadoSí"]);
  await expect(card).toContainText("«En la última salida la llevaba en la mochila.»");
});

test("a rejected change leaves the record as it was, and what was sent the first time is not lost", async ({ page }) => {
  await inside(page, "salud-rechazada");
  await page.goto(healthPlace(NORA));
  await expect(page.getByText("«¿Puedes escribir cada cuántas horas la toma?»")).toBeVisible();
  await expect(page.getByText("1 pastilla")).toBeVisible();
  await page.goto(healthPlace(MARIO));
  await page.getByRole("link", { name: "Corregir y enviar otra vez" }).click();
  await expect(page.getByRole("checkbox", { name: /Medicación 1 anotada/ })).toBeVisible();
});

test("who can only see it is told who can change it, and has no way to", async ({ page }) => {
  await inside(page, "salud-solo-ver", SERGIO);
  await page.goto(healthPlace(NORA));
  await expect(page.getByText("Puede hacerlo Carla Molina Ruiz. Quién puede lo decide la coordinación del grupo.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Enviar/ })).toHaveCount(0);
  await page.goto(`${healthPlace(NORA)}/rellenar`);
  await page.waitForURL(`**${healthPlace(NORA)}`);
});

test("without the right it is not even asked for, whatever the address", async ({ page }) => {
  await inside(page, "salud-solo-ver", SERGIO);
  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("/health") && asked.push(r.url()));
  for (const place of ["", "/cambio", "/rellenar", "/quien-la-ve"]) {
    await page.goto(`${healthPlace(MARIO)}${place}`);
    await expect(title(page, "No puedes ver esta ficha")).toBeVisible();
    await expect(page.getByText("La ficha de salud de Mario solo la ve quien tiene permiso. Lo gestiona la coordinación del grupo.")).toBeVisible();
  }
  expect(asked).toEqual([]);
  // And the server would not give it either.
  for (const path of ["", "/accesses"]) expect((await page.request.get(`/fake/v1/family/children/${MARIO}/health${path}`, { headers: { "Mikraal-App": "family/1.0.0" } })).ok()).toBe(false);
});

test("losing the right with the screen open takes the record away as soon as it is asked for again", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(healthPlace(NORA));
  await expect(page.getByText("Antihistamínico")).toBeVisible();
  await page.route("**/health", (route) => route.fulfill({ status: 403, contentType: "application/problem+json", body: JSON.stringify({ code: "missing-right", status: 403 }) }));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(title(page, "No puedes ver esta ficha")).toBeVisible();
  await expect(page.getByText("Antihistamínico")).toHaveCount(0);
});

test("a late answer is never shown over somebody else's", async ({ page }) => {
  await inside(page, "salud-rellenada");
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/children/${NORA}/health`, async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response }).catch(() => undefined);
  });
  await page.goto(`/familia/${NORA}`);
  await page.getByRole("link", { name: /Ficha de salud/ }).click();
  await page.waitForURL(`**${healthPlace(NORA)}`);
  await page.getByRole("link", { name: "Volver" }).click();
  await page.getByRole("link", { name: "Volver" }).click();
  await page.getByRole("link", { name: /Mario/ }).first().click();
  await page.getByRole("link", { name: /Ficha de salud/ }).click();
  await expect(page.getByText("No tiene alergias")).toBeVisible();
  release();
  await page.waitForTimeout(500);
  await expect(page.getByText("Frutos secos")).toHaveCount(0);
  await expect(page.getByText("No tiene alergias")).toBeVisible();
});

test("the screen is covered in the background", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(healthPlace(NORA));
  await expect(page.getByText("Antihistamínico")).toBeVisible();
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
      return document.elementFromPoint(100, 300)?.closest("[data-testid=cover]") !== null;
    }, hidden);
  expect(await hide(true)).toBe(true);
  expect(await hide(false)).toBe(false);
});

test("who has opened it is told, also when nobody has", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(healthPlace(NORA));
  await page.getByRole("link", { name: /Quién la ve/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Andrés Gil Navas" })).toContainText("Coordinación de grupo");
  await inside(page, "familia");
  await page.goto(`${healthPlace(NORA)}/quien-la-ve`);
  await expect(page.getByText("Nadie del grupo la ha abierto todavía.")).toBeVisible();
});

test("an adult is spoken to, and signs their own declaration", async ({ page }) => {
  await inside(page, "titular", SOFIA_PRIETO);
  await page.goto("/familia");
  await page.getByRole("link", { name: /Ficha de salud/ }).click();
  await expect(title(page, "Tu ficha de salud")).toBeVisible();
  await expect(page.getByText("¿La llevas encima?")).toBeVisible();
  await page.getByRole("link", { name: "Enviar un cambio" }).click();
  await page.getByRole("checkbox", { name: /Enfermedades/ }).click();
  await press(page, "Cambiar 1 cosa");
  await answer(page, "¿Tienes alguna enfermedad o lesión?", "No");
  await expect(page.getByText("No tienes ninguna")).toBeVisible();
  await press(page, "Seguir");
  await expect(page.getByText(/Declaro que mis datos de salud/)).toBeVisible();
  await press(page, "Firmar y enviar");
  await expect(page.getByText("Lo revisará la coordinación de Clan. Te avisaremos.")).toBeVisible();
  const mine = await call<{ memberId: string; pendingChange?: unknown }>(page, "GET", "/v1/family/me/health");
  expect(problemsWith("FamilyHealthRecord", mine)).toEqual([]);
  expect(mine).toMatchObject({ memberId: SOFIA, pendingChange: { submitted: { conditions: { answer: "no" } } } });
});

test("the home says there is a change, never that it is of health nor what it says", async ({ page }) => {
  await inside(page, "salud-en-revision");
  await page.goto("/inicio");
  await expect(page.getByRole("link", { name: /Un cambio de Nora En revisión desde el jue 5 nov/ })).toHaveAttribute("href", healthPlace(NORA));
  await expect(page.getByText(/salud|pastilla/i)).toHaveCount(0);
});

test("nothing of health is left in the browser, whatever the person does", async ({ page, context }) => {
  const WORD = /zarzamora|600[ +%0-9]*987/i;
  const heard: string[] = [];
  const addresses: string[] = [];
  page.on("console", (m) => heard.push(m.text()));
  page.on("pageerror", (e) => heard.push(`${e.message}\n${e.stack}`));
  page.on("request", (r) => addresses.push(r.url(), JSON.stringify(r.headers())));
  page.on("framenavigated", (f) => addresses.push(f.url()));
  const nothing = async () => expect(await writtenDown(page)).not.toMatch(WORD);

  await inside(page, "familia");
  await fillIn(page);
  await nothing();
  // Failing, trying again and sending.
  await page.route("**/health/change-requests", (route) => route.abort("connectionreset"));
  await press(page, "Firmar y enviar");
  await expect(title(page, "Falta por enviar")).toBeVisible();
  await nothing();
  await page.unroute("**/health/change-requests");
  await press(page, "Volver a intentarlo");
  await expect(title(page, "Enviado")).toBeVisible();
  await nothing();
  await press(page, "Ver la ficha");
  await page.getByRole("link", { name: "Ver el cambio" }).click();
  await expect(page.getByText("Zarzamora medicina")).toBeVisible();
  await nothing();
  // Reading it again, half a change and leaving.
  await page.getByRole("link", { name: "Enviar otro cambio" }).click();
  await page.getByRole("checkbox", { name: /Otras observaciones/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByLabel("Qué conviene saber").fill("Zarzamora sin enviar");
  await nothing();
  await press(page, "Volver");
  await press(page, "Cerrar");
  await press(page, "Salir y perderlo");
  await expect(title(page, "El cambio enviado")).toBeVisible();
  // The home, the family and its record do not carry it.
  const answers: string[] = [];
  page.on("response", async (r) => /\/v1\//.test(r.url()) && !r.url().includes("/health") && answers.push(await r.text().catch(() => "")));
  for (const place of ["/inicio", "/familia", `/familia/${NORA}`, `/familia/${NORA}/documentos`]) {
    await page.goto(place);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.locator("body").innerText()).not.toMatch(WORD);
  }
  await nothing();
  expect(answers.join("\n")).not.toMatch(WORD);
  // Without a connection, the app opens but no answer of health was kept.
  await context.setOffline(true);
  await page.goto(healthPlace(NORA)).catch(() => undefined);
  expect(await page.locator("body").innerText()).not.toMatch(WORD);
  await context.setOffline(false);
  expect(heard.join("\n")).not.toMatch(WORD);
  expect(addresses.join("\n")).not.toMatch(WORD);
});

test("signing out leaves nothing on screen, and «back» asks for the session", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await page.goto(healthPlace(NORA));
  await expect(page.getByText("Antihistamínico")).toBeVisible();
  await page.goto("/familia/cerrar-sesion");
  await page.getByRole("radio", { name: /Solo aquí/ }).click();
  await press(page, "Cerrar sesión");
  await page.waitForURL((url) => !url.pathname.startsWith("/familia"));
  await page.goBack();
  await expect(page.getByText("Antihistamínico")).toHaveCount(0);
});

test("the server failing says so and shows nothing old of anybody", async ({ page }) => {
  await inside(page, "salud-rellenada");
  await setScenario(page, "error");
  await page.goto(healthPlace(NORA));
  await expect(page.getByRole("alert").filter({ hasText: "Algo ha fallado" })).toBeVisible();
});

for (const family of ["familia", "salud-rellenada", "salud-en-revision", "salud-ajustada", "salud-rechazada", "salud-ilegible"] as const) {
  test(`the fake answers of ${family} follow the contract`, async ({ page }) => {
    await inside(page, family, CARLA);
    // The app is who enters the group.
    await page.goto(healthPlace(NORA));
    await expect(title(page, "Ficha de salud")).toBeVisible();
    for (const child of [NORA, MARIO]) {
      expect(problemsWith("FamilyHealthRecord", await record(page, child))).toEqual([]);
      expect(problemsWith("HealthAccesses", await call(page, "GET", `/v1/family/children/${child}/health/accesses`))).toEqual([]);
    }
  });
}
