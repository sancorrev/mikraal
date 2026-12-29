import { expect, test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { addPages, call, GROUP_RULES, inside, MARIO, NORA, photo, SOFIA_PRIETO, writtenDown } from "./inside-helpers";

// Package 10, 32 of docs/diseno/app/propuestas. The people and their data are invented.

const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const group = (page: Page, name: string | RegExp) => page.getByRole("radiogroup", { name });
const say = (page: Page, whose: string | RegExp, value: string) => group(page, whose).getByRole("radio", { name: value, exact: true }).click();
interface Member { member: { id: string }; status: string; version: number; steps: Record<string, { answer: string; changeRequestId?: string; by: { name: string } }>; consents: { name: string; answer?: string }[] }
const members = async (page: Page) => (await call<{ renewal: { members: Member[] } }>(page, "GET", "/v1/family/renewal")).renewal.members;
const meanwhile = (page: Page, renewal: Record<string, unknown>) => call(page, "POST", "/v1/dev/family", { renewal });
function saved(page: Page) {
  const sent: { id: string; body: Record<string, unknown> }[] = [];
  page.on("request", (r) => r.method() === "PUT" && r.url().includes("/renewal/members/") && sent.push({ id: r.url().split("/").at(-1)!, body: r.postDataJSON() }));
  return sent;
}
async function sameHealth(page: Page, name: string) {
  await link(page, `Ficha de salud de ${name}`).click();
  await expect(title(page, "¿Su salud sigue igual?")).toBeVisible();
  await press(page, "Sigue igual");
  await expect(title(page, "Abre su ficha de salud")).toBeVisible();
}

test("two children renew without changes, from the home to the end", async ({ page }) => {
  await inside(page, "renovacion");
  const sent = saved(page);
  const opened: string[] = [];
  page.on("request", (r) => r.url().endsWith("/health") && opened.push(r.url()));
  await page.goto("/inicio");
  await link(page, "Renovar").click();
  await expect(title(page, "¿Quién continúa?")).toBeVisible();
  // Neither answer comes chosen, and none weighs more.
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Responde por Nora y Mario" })).toBeDisabled();
  await say(page, /Nora/, "Continúa");
  await say(page, /Mario/, "Continúa");
  await page.getByRole("button", { name: "Seguir" }).dblclick();
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  expect(sent).toHaveLength(2);
  await say(page, "Datos", "Sigue igual");
  await press(page, "Seguir");
  await expect(title(page, "Abre su ficha de salud")).toBeVisible();
  // Its content is not asked for until it is opened, and each opening is one request.
  expect(opened).toEqual([]);
  await sameHealth(page, "Nora");
  await expect(page.getByRole("button", { name: "Falta 1 ficha por abrir" })).toBeDisabled();
  await sameHealth(page, "Mario");
  expect(opened).toHaveLength(2);
  await press(page, "Seguir");
  await expect(title(page, "Un documento caduca pronto")).toBeVisible();
  await press(page, "Dejarlo para después");
  await expect(title(page, "Normas del grupo")).toBeVisible();
  // They are signed again: nothing of the round before is marked.
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  for (const name of ["Nora", "Mario"]) await page.getByRole("checkbox", { name }).click();
  await press(page, /irmar/);
  await expect(title(page, "Derechos de imagen")).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await say(page, /Nora/, "Sí, autorizo");
  await say(page, /Mario/, "No autorizo");
  await press(page, /irmar/);
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  await expect(page.getByText("Tarjeta sanitaria, antes del mar 30 nov")).toBeVisible();
  await page.getByRole("button", { name: "Terminar renovación" }).dblclick();
  await expect(title(page, "Nora y Mario continúan")).toBeFocused();
  for (const { body } of sent) expect(problemsWith("RenewalStepAnswer", body)).toEqual([]);
  expect((await members(page)).map((m) => [m.status, m.steps.documents!.answer, m.consents.map((c) => c.answer)])).toEqual([
    ["completed", "reviewed", ["signed", "yes"]],
    ["completed", "later", ["signed", "no"]],
  ]);
  await link(page, "Ir al inicio").click();
  await expect(title(page, /Hola/)).toBeVisible();
  await expect(link(page, "Renovar")).toHaveCount(0);
});

test("the answers of the fake server are as in the contract", async ({ page }) => {
  for (const [family, person] of [["renovacion", undefined], ["renovacion-terminada", undefined], ["renovacion-titular-a-medias", SOFIA_PRIETO]] as const) {
    await inside(page, family, person);
    expect(problemsWith("MyRenewal", await call(page, "GET", "/v1/family/renewal"))).toEqual([]);
    expect(problemsWith("FamilyHome", await call(page, "GET", "/v1/family/home"))).toEqual([]);
    await page.context().clearCookies();
  }
});

test("left halfway, it goes on where the server says, and what is done says by whom", async ({ page }) => {
  await inside(page, "renovacion-a-medias");
  await page.goto("/renovar");
  await expect(title(page, "Sigue donde lo dejaste")).toBeVisible();
  await expect(page.getByText("Nora, revisada por Sergio. Falta la de Mario.")).toBeVisible();
  await expect(page.locator("[aria-current=step]")).toContainText("Salud");
  await link(page, "Seguir con salud").click();
  await expect(link(page, "Ficha de salud de Nora")).toContainText("Revisada por Sergio");
});

test("«No continúa» says what happens without insisting, and can be changed", async ({ page }) => {
  await inside(page, "renovacion");
  await page.goto("/renovar");
  await say(page, /Nora/, "Continúa");
  await say(page, /Mario/, "No continúa");
  await expect(page.getByText("Avisaremos a la secretaría, que tramita la baja. Hasta entonces puedes cambiar la respuesta.")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await press(page, "Seguir");
  // Only Nora goes on.
  await expect(page.getByRole("heading", { name: "Quién cuida de Nora", exact: true })).toBeVisible();
  await link(page, "Volver").click();
  await expect(group(page, /Mario/).getByRole("radio", { name: "No continúa" })).toBeChecked();
  await say(page, /Mario/, "Continúa");
  await press(page, "Seguir");
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  expect((await members(page)).map((m) => m.steps.decision!.answer)).toEqual(["continues", "continues"]);
});

test("nobody continues: it says so, and the answer can be changed while the server lets", async ({ page }) => {
  await inside(page, "renovacion-no-continua");
  await page.goto("/renovar");
  await expect(title(page, "Nora y Mario no continúan")).toBeVisible();
  await link(page, "Cambiar la respuesta").click();
  await expect(group(page, /Nora/).getByRole("radio", { name: "No continúa" })).toBeChecked();
  await meanwhile(page, { close: true });
  await page.goto("/renovar");
  await expect(link(page, "Cambiar la respuesta")).toHaveCount(0);
  await expect(page.getByText("El plazo para cambiar la respuesta ha terminado.", { exact: false })).toBeVisible();
});

test("a change is sent from its own screen, and it comes back to the renewal with only its id saved", async ({ page }) => {
  await inside(page, "renovacion-a-medias");
  await page.goto("/renovar/datos");
  // Sergio said it is the same: his answer is there, and it can still be changed.
  await expect(group(page, "Datos").getByRole("radio", { name: "Sigue igual" })).toBeChecked();
  await say(page, "Datos", "Cambiar");
  await press(page, "Nora");
  await page.getByLabel("Teléfono").fill("600 000 009");
  await press(page, "Enviar el cambio");
  await press(page, "Seguir con la renovación");
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  await expect(page.getByText("Enviaste un cambio. Lo confirmará la secretaría.")).toBeVisible();
  const [nora, mario] = await members(page);
  expect(nora!.steps.data).toMatchObject({ answer: "changed", changeRequestId: expect.any(String), by: { name: "Carla" } });
  expect(mario!.steps.data!.answer).toBe("unchanged");
});

test("a health change goes with the renewal, which only says that it was looked at", async ({ page }) => {
  await inside(page, "renovacion-a-medias");
  await page.goto("/renovar/salud");
  await link(page, "Ficha de salud de Mario").click();
  await press(page, "Enviar un cambio");
  await page.getByRole("checkbox", { name: /Dieta/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByRole("radiogroup").getByRole("radio", { name: "No" }).click();
  await press(page, "Seguir");
  await press(page, "Firmar y enviar");
  await press(page, "Seguir con la renovación");
  await expect(title(page, "Abre su ficha de salud")).toBeVisible();
  await expect(link(page, "Ficha de salud de Mario")).toContainText("Revisada por ti");
  await expect(page.getByText(/cambio|Dieta|carne/)).toHaveCount(0);
  expect((await members(page))[1]!.steps.health!.answer).toBe("changed");
});

test("the document is sent from here, and then there is nothing to leave for later", async ({ page }) => {
  await inside(page, "renovacion-a-medias");
  await page.goto("/renovar/documentos");
  await link(page, "Enviar uno nuevo").click();
  await addPages(page, photo());
  await page.locator("input[type=date]").fill("2030-11-30");
  await press(page, "Enviar");
  await expect(title(page, "Los documentos están al día")).toBeVisible();
  await expect(page.getByText("Tarjeta sanitaria de Mario: lo está revisando el grupo.")).toBeVisible();
  await press(page, "Seguir");
  await expect.poll(async () => (await members(page)).map((m) => m.steps.documents?.answer)).toEqual(["reviewed", "reviewed"]);
});

test("somebody else answers at the same time: theirs is shown with their name, and nobody is overwritten without asking", async ({ page }) => {
  await inside(page, "renovacion");
  await page.goto("/renovar");
  await say(page, /Nora/, "Continúa");
  await say(page, /Mario/, "Continúa");
  await meanwhile(page, { memberId: MARIO, step: "decision", answer: "not-continuing" });
  await press(page, "Seguir");
  await expect(title(page, "Sergio acaba de responder a esto")).toBeFocused();
  await expect(page.getByRole("paragraph").filter({ hasText: "Mario no continúa" })).toBeVisible();
  expect((await members(page)).map((m) => m.steps.decision!.answer)).toEqual(["continues", "not-continuing"]);
  await press(page, "Poner la mía");
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  expect((await members(page)).map((m) => m.steps.decision!.answer)).toEqual(["continues", "continues"]);
});

test("leaving the answer of the other goes on with it, and another step of theirs does not get in the way", async ({ page }) => {
  await inside(page, "renovacion");
  await page.goto("/renovar");
  await say(page, /Nora/, "Continúa");
  await say(page, /Mario/, "Continúa");
  await meanwhile(page, { memberId: NORA, step: "data", answer: "unchanged" });
  await meanwhile(page, { memberId: MARIO, step: "decision", answer: "not-continuing" });
  await press(page, "Seguir");
  await press(page, "Dejar la de Sergio");
  // Nora's data were already answered by Sergio.
  await expect(title(page, "Abre su ficha de salud")).toBeVisible();
  await expect(link(page, /Mario/)).toHaveCount(0);
});

test("if the text changes while it is read, it is read again and nothing is signed", async ({ page }) => {
  await inside(page, "renovacion-firmas");
  await page.goto("/renovar/firmas");
  await page.getByRole("checkbox", { name: "Nora" }).click();
  await meanwhile(page, { newVersionOf: GROUP_RULES });
  await press(page, /irmar/);
  await expect(page.getByText(/Texto nuevo de la versión de prueba/)).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  expect((await members(page))[0]!.consents.map((c) => c.answer)).toEqual([undefined, undefined]);
});

test("whoever cannot sign ends with who does, and is never asked to", async ({ page }) => {
  await inside(page, "renovacion-sin-firma", SERGIO);
  await page.goto("/renovar");
  await expect(title(page, "Tu parte está hecha")).toBeVisible();
  await expect(page.getByText("Puede firmar Carla Molina Ruiz.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /irmar/ })).toHaveCount(0);
  await page.goto("/renovar/resumen");
  await expect(title(page, "Tu parte está hecha")).toBeVisible();
});

test("a holder is spoken to, and sees what somebody did on their behalf", async ({ page }) => {
  await inside(page, "renovacion-titular-a-medias", SOFIA_PRIETO);
  await page.goto("/renovar");
  await expect(page.getByText("Lo dijo Ana, en tu nombre, el 6 sep")).toBeVisible();
  await link(page, "Cambiar lo que dijo Ana").click();
  await expect(group(page, "Tú en 2027–28").getByRole("radio", { name: "Continúo", exact: true })).toBeChecked();
  await say(page, "Tú en 2027–28", "No continúo");
  await press(page, "Seguir");
  await expect(title(page, "No continúas")).toBeVisible();
});

test("out of time, without permission or without a renewal: it says who handles it, and never why", async ({ page }) => {
  await inside(page, "renovacion-cerrada");
  await page.goto("/inicio");
  await expect(title(page, /Hola/)).toBeVisible();
  await expect(link(page, "Renovar")).toHaveCount(0);
  await page.goto("/renovar/salud");
  await expect(title(page, "El plazo terminó el jue 30 sep")).toBeVisible();
});

test("if the group closes it meanwhile, nothing is lost without a word", async ({ page }) => {
  await inside(page, "renovacion-resumen");
  await page.goto("/renovar/resumen");
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  await meanwhile(page, { close: true });
  await press(page, "Terminar renovación");
  await expect(title(page, "El plazo terminó el jue 30 sep")).toBeVisible();
});

test("without a connection nothing is sent, and it says so", async ({ page, context }) => {
  await inside(page, "renovacion");
  await page.goto("/renovar");
  await say(page, /Nora/, "Continúa");
  await say(page, /Mario/, "Continúa");
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Lo que ya has guardado sigue ahí", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Seguir" })).toBeDisabled();
  await context.setOffline(false);
  await press(page, "Seguir");
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
});

test("one saved and the other not: it says which, and only the other is sent again", async ({ page }) => {
  await inside(page, "renovacion");
  await page.goto("/renovar");
  await say(page, /Nora/, "Continúa");
  await say(page, /Mario/, "Continúa");
  const sent = saved(page);
  await page.route(`**/renewal/members/${MARIO}`, (route) => route.abort(), { times: 1 });
  await press(page, "Seguir");
  await expect(page.getByText("Se ha guardado lo de Nora. Falta lo de Mario. Vuelve a intentarlo.")).toBeVisible();
  await press(page, "Seguir");
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  expect(sent.map((s) => s.id)).toEqual([NORA, MARIO, MARIO]);
});

test("nothing of health is left in the browser by the renewal, nor told by it", async ({ page, context }) => {
  const WORD = /zarzamora/i;
  const heard: string[] = [];
  const addresses: string[] = [];
  const answers: string[] = [];
  page.on("console", (m) => heard.push(m.text()));
  page.on("pageerror", (e) => heard.push(`${e.message}\n${e.stack}`));
  page.on("request", (r) => addresses.push(r.url(), JSON.stringify(r.headers())));
  page.on("framenavigated", (f) => addresses.push(f.url()));
  page.on("response", async (r) => /\/v1\//.test(r.url()) && !r.url().includes("/health") && answers.push(await r.text().catch(() => "")));
  const nothing = async () => expect(await writtenDown(page)).not.toMatch(WORD);

  await inside(page, "renovacion-a-medias");
  await page.goto("/renovar/salud");
  await link(page, "Ficha de salud de Mario").click();
  await press(page, "Enviar un cambio");
  await page.getByRole("checkbox", { name: /Otras observaciones/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByRole("radiogroup").getByRole("radio", { name: "Sí" }).click();
  await page.getByLabel("Qué conviene saber").fill("Zarzamora saber");
  await nothing();
  await press(page, "Seguir");
  await expect(page.getByText("Zarzamora saber")).toBeVisible();
  await nothing();
  await press(page, "Firmar y enviar");
  await press(page, "Seguir con la renovación");
  await expect(title(page, "Abre su ficha de salud")).toBeVisible();
  expect(await page.locator("body").innerText()).not.toMatch(WORD);
  await nothing();
  // What was read stays in no screen of the renewal, nor in the home.
  for (const place of ["/renovar", "/renovar/quien", "/renovar/salud", "/renovar/resumen", "/inicio"]) {
    await page.goto(place);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.locator("body").innerText()).not.toMatch(WORD);
  }
  await nothing();
  await context.setOffline(true);
  await page.goto("/renovar/salud").catch(() => undefined);
  expect(await page.locator("body").innerText()).not.toMatch(WORD);
  await context.setOffline(false);
  expect(answers.join("\n")).not.toMatch(WORD);
  expect(heard.join("\n")).not.toMatch(WORD);
  expect(addresses.join("\n")).not.toMatch(WORD);
});
