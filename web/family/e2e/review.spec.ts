import { expect, test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { addPages, call, inside, MARIO, NORA, PERIOD, photo, reviewPlace, SOFIA, SOFIA_PRIETO, writtenDown } from "./inside-helpers";

// Package 08, 31 of docs/diseno/app/propuestas. The people and their data are invented.

const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const answer = (page: Page, card: string | RegExp, value: string) => page.getByRole("radiogroup", { name: card }).getByRole("radio", { name: value }).click();
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
interface Period {
  members: { member: { id: string }; healthOpened: boolean; confirmation?: { blocks: Record<string, string>; confirmedBy: { isMe: boolean } } }[];
}
const periods = async (page: Page) => (await call<{ updatePeriods: Period[] }>(page, "GET", "/v1/family/update-periods")).updatePeriods;
const confirms = (page: Page) => {
  const sent: { id: string; confirmations: { memberId: string; blocks: Record<string, string> }[] }[] = [];
  page.on("request", (r) => r.url().endsWith("/confirm") && sent.push(r.postDataJSON()));
  return sent;
};
async function together(page: Page) {
  await answer(page, "Datos", "Sigue igual");
  await answer(page, /Quién cuida/, "Sigue igual");
  await answer(page, "Documentos", "Visto");
}
async function sameHealth(page: Page, name: string) {
  await link(page, `Salud de ${name}`).click();
  await expect(title(page, "¿Su salud sigue igual?")).toBeVisible();
  await press(page, "Sigue igual");
  await expect(title(page, "¿Sigue todo igual?")).toBeVisible();
}

test("a whole review from the home: a card answers for both, and health is opened one by one", async ({ page }) => {
  await inside(page, "revision");
  const sent = confirms(page);
  const asked: string[] = [];
  page.on("request", (r) => r.url().endsWith("/health") && asked.push(r.url()));
  await page.goto("/inicio");
  await page.locator("a[href^='/revisar/']").click();
  await expect(page.getByRole("button", { name: "Te faltan 5 cosas" })).toBeDisabled();
  await answer(page, "Datos", "Sigue igual");
  // Folded into a line, and the keyboard stays on it.
  await expect(page.getByRole("button", { name: /^Datos/ })).toBeFocused();
  await answer(page, /Quién cuida/, "Sigue igual");
  await answer(page, "Documentos", "Visto");
  // No health has been asked for until one is opened.
  expect(asked).toEqual([]);
  await sameHealth(page, "Nora");
  await expect(page.getByRole("button", { name: "Te falta 1 cosa" })).toBeDisabled();
  await sameHealth(page, "Mario");
  await link(page, "Seguir").click();
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  await page.getByRole("button", { name: "Enviar respuesta" }).dblclick();
  await expect(title(page, "Ya has respondido")).toBeFocused();
  expect(sent).toHaveLength(1);
  expect(problemsWith("UpdateConfirmation", sent[0])).toEqual([]);
  const same = { data: "unchanged", guardians: "unchanged", documents: "unchanged", health: "unchanged" };
  expect(sent[0]!.confirmations).toEqual([{ memberId: NORA, blocks: same }, { memberId: MARIO, blocks: same }]);
  await page.goto("/inicio");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("a[href^='/revisar/']")).toHaveCount(0);
});

test("something that changes is sent from its own screen, and coming back it is marked for that child only", async ({ page }) => {
  await inside(page, "revision");
  const sent = confirms(page);
  await page.goto(reviewPlace);
  await answer(page, "Datos", "Cambiar");
  await expect(title(page, "¿De quién son los datos?")).toBeVisible();
  await press(page, "Nora");
  await page.getByLabel("Teléfono").fill("600 000 009");
  await press(page, "Enviar el cambio");
  await press(page, "Volver a la revisión");
  // Mario's is still asked about, with what was said of Nora beside it.
  const card = page.locator("section").filter({ has: page.getByRole("radiogroup", { name: "Datos" }) });
  await expect(card).toContainText("Enviaste un cambio. Lo confirmará la secretaría.");
  await answer(page, "Datos", "Sigue igual");
  await expect(page.getByRole("button", { name: /^Datos/ })).toContainText("Nora: Enviaste un cambio.");

  await answer(page, "Documentos", "Enviar uno nuevo");
  await page.locator("section").filter({ hasText: "Mario" }).getByRole("button", { name: /Tarjeta sanitaria/ }).click();
  await addPages(page, photo());
  await page.locator("input[type=date]").fill("2030-11-30");
  await press(page, "Enviar");
  await answer(page, "Documentos", "Visto");
  await answer(page, /Quién cuida/, "Cambiar");
  await expect(page.getByText("Ha cambiado. Cuéntaselo a la coordinación: aquí no se puede editar.")).toBeVisible();

  await link(page, "Salud de Mario").click();
  await press(page, "Enviar un cambio");
  await page.getByRole("checkbox", { name: /Dieta/ }).click();
  await press(page, "Cambiar 1 cosa");
  await page.getByRole("radiogroup").getByRole("radio", { name: "No" }).click();
  await press(page, "Seguir");
  await press(page, "Firmar y enviar");
  await press(page, "Volver a la revisión");
  await expect(link(page, /Salud de Mario/)).toContainText("Enviaste un cambio. Lo revisará la coordinación de Manada.");
  await sameHealth(page, "Nora");
  await link(page, "Seguir").click();
  await press(page, "Enviar respuesta");
  await expect(title(page, "Ya has respondido")).toBeVisible();
  expect(sent[0]!.confirmations).toEqual([
    { memberId: NORA, blocks: { data: "changed", guardians: "changed", documents: "unchanged", health: "unchanged" } },
    { memberId: MARIO, blocks: { data: "unchanged", guardians: "changed", documents: "changed", health: "changed" } },
  ]);
});

test("a line is opened again to answer something else, and going out to change without sending answers nothing", async ({ page }) => {
  await inside(page, "revision");
  await page.goto(reviewPlace);
  await answer(page, /Quién cuida/, "Sigue igual");
  await press(page, /^Quién cuida/);
  const pair = page.getByRole("radiogroup", { name: /Quién cuida/ });
  await expect(pair.getByRole("radio", { name: "Sigue igual" })).toBeChecked();
  await answer(page, /Quién cuida/, "Cambiar");
  await expect(page.getByRole("button", { name: /^Quién cuida/ })).toContainText("Ha cambiado");
  await answer(page, "Datos", "Cambiar");
  await press(page, "Mario");
  await expect(title(page, "¿Qué ha cambiado?")).toBeVisible();
  await press(page, "Cerrar");
  await expect(title(page, "¿Sigue todo igual?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Te faltan 4 cosas" })).toBeVisible();
});

test("if the other guardian answered for one, it is said with their name and only the other is left", async ({ page }) => {
  await inside(page, "revision-de-uno");
  await page.goto(reviewPlace);
  await expect(page.getByText("Sergio ya ha respondido, el sáb 14 nov 2026")).toBeVisible();
  await expect(link(page, "Salud de Nora")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Te faltan 4 cosas" })).toBeVisible();
  await together(page);
  await sameHealth(page, "Mario");
  await link(page, "Seguir").click();
  await press(page, "Enviar respuesta");
  await expect(title(page, "Ya está respondido")).toBeVisible();
});

test("if somebody else answers while this one does, theirs stays and it is explained", async ({ page }) => {
  await inside(page, "revision");
  await page.goto(reviewPlace);
  await together(page);
  await sameHealth(page, "Nora");
  await sameHealth(page, "Mario");
  await link(page, "Seguir").click();
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  const blocks = { data: "changed", guardians: "unchanged", documents: "unchanged", health: "changed" };
  await call(page, "POST", `/v1/family/update-periods/${PERIOD}/confirm`, { id: "0193f1a0-0000-7000-a000-000000000997", confirmations: [NORA, MARIO].map((memberId) => ({ memberId, blocks })) });
  await press(page, "Enviar respuesta");
  await expect(title(page, "Ya has respondido")).toBeVisible();
  expect((await periods(page))[0]!.members.map((m) => m.confirmation!.blocks)).toEqual([blocks, blocks]);
});

test("a lost answer keeps what was said, and trying again does not answer twice", async ({ page }) => {
  await inside(page, "revision");
  const sent = confirms(page);
  await page.goto(reviewPlace);
  await together(page);
  await sameHealth(page, "Nora");
  await sameHealth(page, "Mario");
  await link(page, "Seguir").click();
  await page.route("**/confirm", async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  }, { times: 1 });
  await press(page, "Enviar respuesta");
  await expect(page.getByText(/no se enviará dos veces/)).toBeVisible();
  await press(page, "Enviar respuesta");
  await expect(title(page, "Ya has respondido")).toBeVisible();
  expect(new Set(sent.map((s) => s.id)).size).toBe(1);
});

test("without a connection it is not sent, and nothing of the review is written down", async ({ page, context }) => {
  await inside(page, "revision");
  const heard: string[] = [];
  page.on("console", (m) => heard.push(m.text()));
  await page.goto(reviewPlace);
  await together(page);
  await link(page, "Salud de Nora").click();
  await expect(page.getByText("Antihistamínico")).toBeVisible();
  const during = await writtenDown(page);
  await press(page, "Sigue igual");
  await sameHealth(page, "Mario");
  await link(page, "Seguir").click();
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole("button", { name: "Enviar respuesta" })).toBeDisabled();
  await context.setOffline(false);
  for (const kept of [during, await writtenDown(page), heard.join("\n")]) expect(kept).not.toMatch(/Antihistamínico|Se le hinchan|No come carne/);
});

test("what is answered goes away with the page, and the summary without answers leads to them", async ({ page }) => {
  await inside(page, "revision");
  await page.goto(reviewPlace);
  await together(page);
  await page.goto(`${reviewPlace}/resumen`);
  await page.waitForURL(`**${reviewPlace}`);
  await expect(page.getByRole("button", { name: "Te faltan 5 cosas" })).toBeVisible();
});

test("a health record left empty is «Sin rellenar» at every step, and holds nothing back", async ({ page }) => {
  await inside(page, "revision-sin-ficha");
  const sent = confirms(page);
  await page.goto(reviewPlace);
  await together(page);
  await sameHealth(page, "Mario");
  await link(page, "Salud de Nora").click();
  await expect(page.getByRole("button", { name: "Sigue igual" })).toHaveCount(0);
  await press(page, "Dejarla sin rellenar");
  await expect(link(page, /Salud de Nora/)).toContainText("Sin rellenar");
  await expect(link(page, /Salud de Mario/)).toContainText("Sigue igual");
  await link(page, "Seguir").click();
  const health = (name: string) => page.getByRole("listitem").filter({ hasText: `Salud de ${name}` });
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  await expect(health("Nora")).toContainText("Sin rellenar");
  await expect(health("Nora")).not.toContainText("Sigue igual");
  await press(page, "Enviar respuesta");
  await expect(title(page, "Ya has respondido")).toBeVisible();
  await expect(health("Nora")).toContainText("Sin rellenar");
  await expect(health("Mario")).toContainText("Sigue igual");
  // The app does not say it is empty: the server does, on keeping it.
  expect(sent.flatMap((s) => s.confirmations.map((c) => c.blocks.health))).toEqual(["unchanged", "unchanged"]);
  expect((await periods(page))[0]!.members.map((m) => m.confirmation?.blocks.health)).toEqual(["not-filled", "unchanged"]);
  expect(problemsWith("FamilyUpdatePeriods", await call(page, "GET", "/v1/family/update-periods"))).toEqual([]);
});

test("who cannot answer is told who manages it, and one that is not open says so", async ({ page }) => {
  await inside(page, "revision-sin-permiso", SERGIO);
  await page.goto(reviewPlace);
  await expect(title(page, "No puedes responder a esta revisión")).toBeVisible();
  await page.goto("/revisar/0193f1a0-0000-7000-a000-000000000999");
  await expect(title(page, "Esta revisión ya no está abierta")).toBeVisible();
});

test("an adult answers for their own record, and is spoken to", async ({ page }) => {
  await inside(page, "revision-titular", SOFIA_PRIETO);
  const sent = confirms(page);
  await page.goto(reviewPlace);
  await answer(page, "Datos", "Sigue igual");
  await answer(page, "Quién puede actuar por ti", "Sigue igual");
  await answer(page, "Documentos", "Visto");
  await link(page, "Tu salud").click();
  await expect(title(page, "¿Tu salud sigue igual?")).toBeVisible();
  await press(page, "Sigue igual");
  await link(page, "Seguir").click();
  await press(page, "Enviar respuesta");
  await expect(title(page, "Ya has respondido")).toBeVisible();
  expect(sent[0]!.confirmations.map((c) => c.memberId)).toEqual([SOFIA]);
});

for (const family of ["revision", "revision-de-uno", "revision-respondida", "revision-sin-permiso", "revision-titular", "revision-sin-ficha"] as const) {
  test(`the fake update periods of ${family} follow the contract`, async ({ page }) => {
    await inside(page, family, family === "revision-titular" ? SOFIA_PRIETO : undefined);
    await page.goto(reviewPlace);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const answer = await call(page, "GET", "/v1/family/update-periods");
    expect((await periods(page)).length).toBe(1);
    expect(problemsWith("FamilyUpdatePeriods", answer)).toEqual([]);
    expect(problemsWith("FamilyHome", await call(page, "GET", "/v1/family/home"))).toEqual([]);
  });
}
