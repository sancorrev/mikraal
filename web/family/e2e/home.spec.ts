import { expect, test } from "@playwright/test";
import { setScenario } from "./account-helpers";
import { NORA as NORA_DATA, NORA_GUARDIANS, readDraft, seedDraft, sentApplication, SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { ANA, call, documentPlace, documents, HEALTH_CARD, IDENTITY, IMAGE_RIGHTS, inside, INVITATION, MARIO, NORA, SOFIA } from "./inside-helpers";

// Package 09, 15 A and 26 of docs/diseno/app/propuestas, and the frame: bottom bar, active group, what is not built yet.

test("the first thing to do is the only big one, and each row leads to it with the child chosen", async ({ page }) => {
  await inside(page, "familia");
  await page.goto("/inicio");
  await expect(page.getByText("Tienes 3 cosas por hacer.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Enviar otra vez" })).toHaveAttribute("href", documents(NORA));
  await expect(page.getByRole("link", { name: /Derechos de imagen Mario · Falta tu firma/ })).toHaveAttribute("href", `/firmar/${IMAGE_RIGHTS}/${MARIO}`);
  await expect(page.getByRole("link", { name: /Documento de identidad Mario · Falta entregarlo/ })).toHaveAttribute("href", `${documentPlace(MARIO, IDENTITY)}/entregar`);
  await page.getByRole("link", { name: /Tarjeta sanitaria Mario · En revisión/ }).click();
  await page.waitForURL(`**${documentPlace(MARIO, HEALTH_CARD)}`);
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
});

test("the selector asks the server for one person, also with the keyboard", async ({ page }) => {
  await inside(page, "familia");
  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("/family/home") && asked.push(new URL(r.url()).search));
  await page.goto("/inicio");
  await page.getByRole("radio", { name: "Mario" }).click();
  await expect(page.getByText("Tienes 2 cosas por hacer.")).toBeVisible();
  await expect(page.getByText("Enviar otra vez")).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Nora" })).toBeFocused();
  await expect(page.getByText("Tienes 1 cosa por hacer.")).toBeVisible();
  expect(asked).toEqual(["", `?memberId=${MARIO}`, `?memberId=${NORA}`]);
});

test("if one person's could not load, nobody else's is shown under their name", async ({ page }) => {
  await inside(page, "familia");
  await page.goto("/inicio");
  await expect(page.getByText("Tienes 3 cosas por hacer.")).toBeVisible();
  await setScenario(page, "error");
  await page.getByRole("radio", { name: "Mario" }).click();
  await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
  await expect(page.getByText("Tarjeta sanitaria")).toHaveCount(0);
  await setScenario(page, "normal");
  await page.getByRole("button", { name: "Volver a cargar" }).click();
  await expect(page.getByText("Tienes 2 cosas por hacer.")).toBeVisible();
});

test("«Estás al día» only when the server says so", async ({ page }) => {
  await inside(page, "al-dia");
  await page.goto("/inicio");
  await expect(page.getByText("Estás al día")).toBeVisible();
  // What is in the group's hands does not count.
  await expect(page.getByText("En revisión desde el", { exact: false })).toBeVisible();
});

test("an area that did not load: «al menos», which one, and never «al día»", async ({ page }) => {
  await inside(page, "area-caida");
  await page.goto("/inicio");
  await expect(page.getByText("Tienes al menos 3 cosas por hacer.")).toBeVisible();
  await expect(page.getByText("No han cargado tus solicitudes de plaza")).toBeVisible();
  // Nothing pending of what did load is not the same as nothing pending.
  await page.route("**/family/home**", async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    await route.fulfill({ response: answer, json: { ...body, pending: { total: 0, items: [] } } });
  });
  await page.getByRole("button", { name: "Volver a cargar" }).click();
  await expect(page.getByText("Falta algo por cargar")).toBeVisible();
  await expect(page.getByText("Estás al día")).toHaveCount(0);
});

test("with more than three, the rest is one press away", async ({ page }) => {
  await inside(page, "muchos-pendientes");
  await page.goto("/inicio");
  const more = page.getByRole("region").or(page.locator("section")).filter({ has: page.getByRole("heading", { name: "También te toca" }) });
  await expect(more.getByRole("link")).toHaveCount(2);
  await page.getByRole("button", { name: "Ver los 5 pendientes" }).click();
  await expect(more.getByRole("link")).toHaveCount(4);
  await expect(more.getByRole("link").nth(2)).toBeFocused();
});

test("a kind the app does not know gets a row, not an error", async ({ page }) => {
  await inside(page, "familia");
  await page.route("**/family/home**", async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    body.pending.items[1] = { ...body.pending.items[1], kind: "something-new", reference: null, target: { ...body.pending.items[1].target, screen: "something-new" } };
    await route.fulfill({ response: answer, json: body });
  });
  await page.goto("/inicio");
  await expect(page.getByRole("link", { name: /Algo pendiente .*Actualiza la app para verlo/ })).toBeVisible();
});

test.describe("without a group", () => {
  test("nothing: look for one, or an invitation", async ({ page }) => {
    await inside(page, "sin-grupo");
    await page.goto("/inicio");
    await expect(page.getByRole("heading", { name: "Hola, Carla" })).toBeVisible();
    await expect(page.getByText("Aún no estás en ningún grupo")).toBeVisible();
    await page.getByRole("link", { name: "Tengo una invitación" }).click();
    await expect(page.getByRole("heading", { name: "No hay ninguna invitación" })).toBeVisible();
    await page.getByRole("link", { name: "Cerrar" }).click();
    await page.getByRole("link", { name: "Buscar mi grupo" }).click();
    await page.waitForURL("**/buscar-grupo");
  });

  test("an invitation goes first", async ({ page }) => {
    await inside(page, "invitacion", SERGIO);
    await page.goto("/inicio");
    await expect(page.getByText("Para unirte como familia de Nora y Mario.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver la invitación" })).toHaveAttribute("href", /^\/invitaciones\/[0-9a-f-]{36}$/);
  });

  test("if the invitations did not load, it says so", async ({ page }) => {
    await inside(page, "sin-grupo");
    await page.route("**/fake/v1/invitations", (route) => route.fulfill({ status: 500, json: { code: "internal" }, contentType: "application/problem+json" }));
    await page.goto("/inicio");
    await expect(page.getByText("No han cargado tus invitaciones")).toBeVisible();
  });

  test("an application sent is in the group's hands, and opens as it was sent", async ({ page }) => {
    await inside(page, "sin-grupo");
    await sentApplication(page);
    await page.goto("/inicio");
    await expect(page.getByText("Ahora le toca al grupo")).toBeVisible();
    await page.getByRole("link", { name: /Plaza para Nora/ }).click();
    await page.waitForURL(/\/solicitud\/enviada\/[0-9a-f-]{36}$/);
    await expect(page.getByText("Decide la coordinación de Tropa")).toBeVisible();
  });

  test("one half done on another device is brought from the server, at its step", async ({ page }) => {
    await inside(page, "sin-grupo");
    const id = await seedDraft(page, { step: "/solicitud/fecha", member: { name: NORA_DATA.name, surnames: NORA_DATA.surnames }, guardians: NORA_GUARDIANS, onServer: true });
    await page.evaluate(() => new Promise((done) => (indexedDB.deleteDatabase("mikraal").onsuccess = done)));
    await page.goto("/inicio");
    await expect(page.getByText("Plaza para Nora")).toBeVisible();
    await page.getByRole("link", { name: "Seguir con la solicitud" }).click();
    await page.waitForURL("**/solicitud/fecha");
    expect(await readDraft(page)).toMatchObject({ draft: { id, member: { name: "Nora" } } });
  });
});

test("the bottom bar says where you are and goes to Familia, where the sessions are closed", async ({ page }) => {
  await inside(page, "familia");
  await page.goto("/inicio");
  const bar = page.getByRole("navigation", { name: "Principal" });
  await expect(bar.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await bar.getByRole("link", { name: "Familia" }).click();
  await page.waitForURL("**/familia");
  await expect(bar.getByRole("link", { name: "Familia" })).toHaveAttribute("aria-current", /page|true/);
  await page.getByRole("link", { name: /Nora/ }).click();
  await page.waitForURL(`**/familia/${NORA}`);
  await page.getByRole("link", { name: "Volver" }).click();
  await page.getByRole("link", { name: /Cerrar sesión/ }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.goto("/familia");
  // With the invented data, whoever has no session starts at 03; with the real API, at /entrar (e2e-real).
  await page.waitForURL("**/crear-cuenta");
});

test("with one group it is set alone; with several, the person chooses and can change", async ({ page }) => {
  await inside(page, "varios-grupos");
  await page.goto("/inicio");
  await page.getByRole("button", { name: /Brezo 214/ }).click();
  await expect(page.getByRole("heading", { name: "Hola, Carla" })).toBeVisible();
  await expect(page.getByText("Mario")).toHaveCount(0);
  await page.goto("/familia");
  await expect(page.getByRole("link", { name: /Nora/ })).toBeVisible();
  await page.getByRole("link", { name: /Cambiar/ }).click();
  await page.getByRole("button", { name: /Brezo Alto 61/ }).click();
  await expect(page.getByRole("link", { name: /Mario/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Nora/ })).toHaveCount(0);
  // The choice is the session's, not the browser's.
  await page.reload();
  await expect(page.getByRole("link", { name: /Mario/ })).toBeVisible();
});

test("without a connection, what was there stays, with its time", async ({ page, context }) => {
  await inside(page, "familia");
  await page.goto("/inicio");
  await expect(page.getByText("Tienes 3 cosas por hacer.")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/Sin conexión\. Esto es lo que había a las \d\d:\d\d\./)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Sin conexión.", { exact: false })).toHaveCount(0);
});

test("the fake server answers as the contract says", async ({ page }) => {
  await inside(page, "familia");
  const get = (path: string) => call(page, "GET", path);
  expect(problemsWith("Contexts", await get("/v1/accounts/me/contexts"))).toEqual([]);
  await page.goto("/inicio");
  await expect(page.getByText("Tienes 3 cosas por hacer.")).toBeVisible();
  expect(problemsWith("FamilyHome", await get("/v1/family/home"))).toEqual([]);
  expect(problemsWith("MyChildren", await get("/v1/family/children"))).toEqual([]);
  expect(problemsWith("ChildRecord", await get(`/v1/family/children/${NORA}`))).toEqual([]);
  for (const child of [NORA, MARIO]) expect(problemsWith("DocumentOverview", await get(`/v1/family/children/${child}/documents`))).toEqual([]);
  expect(problemsWith("FamilyDocumentDetail", await get(`/v1/family/children/${NORA}/documents/${HEALTH_CARD}`))).toEqual([]);
  expect(problemsWith("SignableText", await get(`/v1/family/documents/${IMAGE_RIGHTS}/text?memberId=${NORA}`))).toEqual([]);
  for (const family of ["documentos-sin-cargar", "sin-permiso"]) {
    await call(page, "POST", "/v1/dev/family", { family });
    await page.goto("/inicio");
    await expect(page.getByRole("heading", { name: "Hola, Carla" })).toBeVisible();
    expect(problemsWith("MyChildren", await get("/v1/family/children")), family).toEqual([]);
  }
  await call(page, "POST", "/v1/dev/family", { family: "titular" });
  await page.goto("/familia");
  await expect(page.getByRole("heading", { name: "Quién puede actuar por mí" })).toBeVisible();
  expect(problemsWith("FamilyHome", await get("/v1/family/home"))).toEqual([]);
  expect(problemsWith("MyRecord", await get("/v1/family/me/record"))).toEqual([]);
  expect(problemsWith("MyRecord", await call(page, "PUT", `/v1/family/me/authorizations/${ANA}`, { rights: ["view", "pickup"] }))).toEqual([]);
  expect(problemsWith("DocumentOverview", await get("/v1/family/me/documents"))).toEqual([]);
  expect(problemsWith("FamilyDocumentDetail", await get(`/v1/family/me/documents/${HEALTH_CARD}`))).toEqual([]);
  expect(problemsWith("SignableText", await get(`/v1/family/documents/${IMAGE_RIGHTS}/text?memberId=${SOFIA}`))).toEqual([]);
  expect(problemsWith("Account", await call(page, "PATCH", "/v1/accounts/me", { phone: "600 111 222" }))).toEqual([]);
  await call(page, "POST", "/v1/dev/family", { family: "invitacion" });
  expect(problemsWith("MyInvitations", await get("/v1/invitations"))).toEqual([]);
  expect(problemsWith("AcceptedInvitation", await call(page, "POST", "/v1/invitations/accept", { invitationId: INVITATION }))).toEqual([]);
});
