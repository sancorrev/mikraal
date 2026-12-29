import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BREZO, BREZO_ALTO, recordRequests, RETAMA_LINK, setScenario } from "./account-helpers";
import {
  adjust,
  CARLA,
  listApplications,
  NORA,
  NORA_GUARDIANS,
  readDraft,
  seedDraft,
  sentApplication,
  SERGIO,
  signedInAsCarla,
  startApplication,
  wheelValue,
} from "./application-helpers";
import { problemsWith } from "./contract";

// Package 04 and docs/diseno/app/guia-app.md, screens 08 to 14, with the fake server.

const next = (page: Page) => page.getByRole("button", { name: "Seguir" }).click();

async function fillName(page: Page, name = NORA.name, surnames = NORA.surnames) {
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByLabel("Apellidos").fill(surnames);
}

/** 01 de enero de 2016 is where the wheel starts; this leaves it at 14 de mayo de 2014. */
async function setMay14th2014(page: Page) {
  await adjust(page, "Día", 13);
  await adjust(page, "Mes", 4);
  await adjust(page, "Año", -2);
  await expect.poll(() => wheelValue(page, "Año")).toBe("2014");
}

async function sayImMother(page: Page) {
  await page.getByRole("button", { name: "Decir qué eres de Nora" }).click();
  await page.waitForURL("**/solicitud/persona?n=yo");
  await page.getByRole("radio", { name: "Madre" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL("**/solicitud/tutores");
}

async function addSergio(page: Page) {
  await page.getByRole("button", { name: "Añadir a otra persona" }).click();
  await page.waitForURL("**/solicitud/persona?n=nueva");
  await page.getByLabel("Nombre", { exact: true }).fill(SERGIO.name);
  await page.getByLabel("Apellidos").fill(SERGIO.surnames);
  await page.getByLabel("Correo").fill(SERGIO.email);
  await page.getByRole("radio", { name: "Padre" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL("**/solicitud/tutores");
  await expect(page.getByText("Sergio Vidal Peña")).toBeVisible();
}

/** From 08 to 13 with the example of the images. */
async function reachReview(page: Page) {
  await startApplication(page);
  await next(page);
  await page.waitForURL("**/solicitud/nombre");
  await fillName(page);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  await setMay14th2014(page);
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  await sayImMother(page);
  await addSergio(page);
  await next(page);
  await page.waitForURL("**/solicitud/revisar");
}

test.beforeEach(async ({ page }) => {
  await signedInAsCarla(page);
});

test("reached through its link, the application carries it, and going back returns to it", async ({ page }) => {
  const sent = recordRequests(page);
  await page.goto(`/enlaces/${RETAMA_LINK}`);
  await page.getByRole("link", { name: "Pedir plaza" }).click();
  await page.waitForURL("**/solicitud/para-quien");
  await next(page);
  await page.waitForURL("**/solicitud/nombre");
  await fillName(page);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  await setMay14th2014(page);
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  await expect.poll(() => sent.filter((r) => r.url.endsWith("/v1/family/enrollments")).length).toBeGreaterThan(0);
  const draft = JSON.parse(sent.find((r) => r.url.endsWith("/v1/family/enrollments"))!.body);
  expect(draft.linkCode).toBe(RETAMA_LINK);
  await page.goto("/solicitud/para-quien");
  // Once the draft is read from the device.
  await expect(page.getByRole("link", { name: "Volver" })).toHaveAttribute("href", `/enlaces/${RETAMA_LINK}`);
  await page.getByRole("link", { name: "Volver" }).click();
  await page.waitForURL(`**/enlaces/${RETAMA_LINK}`);
});

test("the whole application, from «Pedir plaza» to «Solicitud enviada», as in the contract", async ({ page }) => {
  const sent = recordRequests(page);
  const answers: { url: string; body: unknown }[] = [];
  page.on("response", async (r) => {
    if (r.url().includes("/v1/family/enrollments") && r.ok()) answers.push({ url: r.url(), body: await r.json().catch(() => null) });
  });

  await page.goto(`/grupos/${BREZO}`);
  await page.getByRole("link", { name: "Pedir plaza" }).click();
  await page.waitForURL("**/solicitud/para-quien");
  await expect(page.getByRole("img", { name: "Paso 1 de 5" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Mi hijo o hija/ })).toHaveAttribute("aria-checked", "true");
  await next(page);
  await page.waitForURL("**/solicitud/nombre");
  await expect(page.getByRole("img", { name: "Paso 2 de 5" })).toBeVisible();
  await fillName(page);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  // The name in the headlines from step 3.
  await expect(page.getByRole("heading", { name: "¿Cuándo nació Nora?" })).toBeVisible();
  await setMay14th2014(page);
  await expect(page.getByText("Este año le toca")).toBeVisible();
  await expect(page.getByText("Tropa", { exact: true })).toBeVisible();
  await expect(page.getByText("De 12 a 14 años")).toBeVisible();
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  await expect(page.getByRole("heading", { name: "¿Quién cuida de Nora?" })).toBeVisible();
  // The person filling in is already there, with the data of the account.
  await expect(page.getByText("Carla Molina Ruiz")).toBeVisible();
  await sayImMother(page);
  await expect(page.getByText("Madre · Eres tú")).toBeVisible();
  await addSergio(page);
  await expect(page.getByText("Sergio recibirá su invitación cuando haya plaza.", { exact: false })).toBeVisible();
  await next(page);
  await page.waitForURL("**/solicitud/revisar");
  await expect(page.getByText("14 de mayo de 2014")).toBeVisible();
  await expect(page.getByText("Tropa, ronda 2026–27")).toBeVisible();
  await expect(page.getByText("Grupo Scout Brezo 214 usará estos datos", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await page.waitForURL("**/solicitud/enviada");
  await expect(page.getByRole("heading", { name: "Solicitud en marcha" })).toBeVisible();
  await expect(page.getByText("Decide la coordinación de Tropa")).toBeVisible();
  await expect(page.getByText("Brezo 214", { exact: false }).first()).toBeVisible();

  // What travelled is the contract's EnrollmentDraft, and what came back its Enrollment.
  const drafts = sent.filter((r) => r.url.endsWith("/fake/v1/family/enrollments") && r.body);
  expect(drafts.length).toBeGreaterThanOrEqual(3);
  for (const r of drafts) expect(problemsWith("EnrollmentDraft", JSON.parse(r.body))).toEqual([]);
  const last = JSON.parse(drafts.at(-1)!.body);
  expect(last.member).toEqual({ name: "Nora", surnames: "Vidal Molina", birthDate: "2014-05-14" });
  expect(last.guardians).toEqual([
    { ...CARLA, relationship: "mother", isMe: true },
    { ...SERGIO, relationship: "father", isMe: false },
  ]);
  for (const a of answers) expect(problemsWith("Enrollment", a.body)).toEqual([]);
  const mine = await listApplications(page);
  expect(problemsWith("MyEnrollments", mine)).toEqual([]);
  expect(mine.enrollments.map((e) => e.status)).toEqual(["submitted"]);

  // Sent: the draft is gone from the device, and nothing personal is anywhere else.
  expect(await readDraft(page)).toBeUndefined();
  for (const r of sent) expect(r.url).not.toMatch(/Nora|Vidal|Sergio|example\.com|2014-05-14/);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
  expect(stored).not.toMatch(/Nora|Vidal|Sergio|Carla/);
});

test("born in 2023: the application goes to the waiting list, without error", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/fecha", member: { name: "Leo", surnames: "Prueba Sintética" }, guardians: NORA_GUARDIANS });
  await page.goto("/solicitud/fecha");
  await adjust(page, "Año", 7);
  await expect.poll(() => wheelValue(page, "Año")).toBe("2023");
  await expect(page.getByText("Lista de espera", { exact: true })).toBeVisible();
  await expect(page.getByText("Ninguna sección encaja con su edad este año.")).toBeVisible();
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  await next(page);
  await page.waitForURL("**/solicitud/revisar");
  await expect(page.getByText("Lista de espera, ronda 2026–27")).toBeVisible();
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await page.waitForURL("**/solicitud/enviada");
  await expect(page.getByText("En lista de espera")).toBeVisible();
  await expect(page.getByText("Decide la coordinación del grupo")).toBeVisible();
  expect((await listApplications(page)).enrollments.map((e) => e.status)).toEqual(["waitlisted"]);
});

test("«Para mí» is not designed yet: a provisional screen that lets go back", async ({ page }) => {
  await startApplication(page);
  await page.getByRole("radio", { name: /Para mí/ }).click();
  await next(page);
  await page.waitForURL("**/solicitud/para-mi");
  await expect(page.getByText("Aquí irá pedir plaza para ti", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Volver" }).click();
  await page.waitForURL("**/solicitud/para-quien");
});

test("each step asks for what it needs before going on", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/nombre" });
  await page.goto("/solicitud/nombre");
  await next(page);
  await expect(page.getByText("Falta este dato.")).toHaveCount(2);
  await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
  await expect(page).toHaveURL(/\/solicitud\/nombre$/);
  // Brothers or sisters: optional, but once said, who.
  await fillName(page);
  await page.getByRole("switch", { name: /Tiene hermanos en el grupo/ }).click();
  await next(page);
  await expect(page.getByLabel("Quién y en qué sección")).toBeFocused();
  await page.getByLabel("Quién y en qué sección").fill("Lucía, en Tropa");
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  const draft = (await readDraft(page)) as { draft: { member: Record<string, string> } };
  expect(draft.draft.member.siblingsInGroup).toBe("Lucía, en Tropa");

  // 11: without saying what you are to the child, it does not go on.
  await page.goto("/solicitud/tutores");
  await next(page);
  await expect(page.getByText("Di qué eres de Nora: pulsa el lápiz junto a tu nombre.")).toBeVisible();
  await expect(page).toHaveURL(/\/solicitud\/tutores$/);

  // 12: name, surnames, an email and what they are.
  await page.getByRole("button", { name: "Añadir a otra persona" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Falta este dato.")).toHaveCount(3);
  await expect(page.getByText("Elige una opción.")).toBeVisible();
  await page.getByLabel("Correo").fill("sergio.vidal");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Escribe un correo completo", { exact: false })).toBeVisible();
});

test("12 edits and removes a person, and there are at most four", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/tutores", member: NORA, guardians: NORA_GUARDIANS });
  await page.goto("/solicitud/tutores");
  await page.getByRole("button", { name: "Editar a Sergio" }).click();
  await page.waitForURL("**/solicitud/persona?n=1");
  await expect(page.getByLabel("Correo")).toHaveValue(SERGIO.email);
  await expect(page.getByRole("radio", { name: "Padre" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: "Tutor legal" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL("**/solicitud/tutores");
  await expect(page.getByText("Tutor legal", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Editar a Sergio" }).click();
  await page.getByRole("button", { name: "Quitar a Sergio" }).click();
  await page.waitForURL("**/solicitud/tutores");
  await expect(page.getByText("Sergio Vidal Peña")).toHaveCount(0);

  for (const name of ["Ana", "Luis", "Eva"]) {
    await page.getByRole("button", { name: "Añadir a otra persona" }).click();
    await page.getByLabel("Nombre", { exact: true }).fill(name);
    await page.getByLabel("Apellidos").fill("Prueba Sintética");
    await page.getByLabel("Correo").fill(`${name.toLowerCase()}@example.com`);
    await page.getByRole("radio", { name: "Tutor legal" }).click();
    await page.getByRole("button", { name: "Guardar" }).click();
    await page.waitForURL("**/solicitud/tutores");
  }
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Añadir a otra persona" })).toHaveCount(0);
  await expect(page.getByText("Ana, Luis y Eva recibirán su invitación cuando haya plaza.", { exact: false })).toBeVisible();
});

test("the wheel: drag, touch a value, the arrows, and days that fit the month", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/fecha", member: { name: "Nora", surnames: "Vidal Molina", birthDate: "2014-03-31" } });
  await page.goto("/solicitud/fecha");
  await expect.poll(() => wheelValue(page, "Día")).toBe("31");
  await expect.poll(() => wheelValue(page, "Mes")).toBe("marzo");
  // 31 March → April: 30.
  await adjust(page, "Mes", 1);
  await expect.poll(() => wheelValue(page, "Mes")).toBe("abril");
  await expect.poll(() => wheelValue(page, "Día")).toBe("30");

  // Touching a value takes it to the band.
  const years = page.locator('[data-value="2012"]');
  await years.click();
  await expect.poll(() => wheelValue(page, "Año")).toBe("2012");
  await expect(page.getByText("Tropa", { exact: true })).toBeVisible();

  // Dragging with the mouse, and letting go between two values, stops on one.
  const day = page.locator('[data-value="30"]').first();
  const box = (await day.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, box.y + box.height / 2 + 60, { steps: 6 });
  await page.mouse.move(box.x + 10, box.y + box.height / 2 + 112, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => wheelValue(page, "Día")).toBe("28");

  // The wheel itself scrolls and stops on a value (as a finger does).
  await page.getByRole("slider", { name: "Año" }).evaluate((input) => {
    const scroller = input.nextElementSibling as HTMLElement;
    scroller.scrollBy({ top: 54 * 3, behavior: "instant" });
  });
  await expect.poll(() => wheelValue(page, "Año")).toBe("2015");
  await expect(page.getByText("Manada", { exact: true })).toBeVisible();

  // The far values in `tinta-suave`, not `gris-control` (guide).
  const far = await page.locator('[data-distance="2"]').first().evaluate((e) => getComputedStyle(e).color);
  expect(far).toBe("rgb(93, 90, 107)");
});

test("browser back goes to the previous step with what was written", async ({ page }) => {
  await startApplication(page);
  await next(page);
  await page.waitForURL("**/solicitud/nombre");
  await fillName(page);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  await page.goBack();
  await page.waitForURL("**/solicitud/nombre");
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Nora");
  await expect(page.getByLabel("Apellidos")).toHaveValue("Vidal Molina");
  // The app's own «back» too, and it does not make history grow.
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  await page.getByRole("link", { name: "Volver" }).click();
  await page.waitForURL("**/solicitud/nombre");
  await page.getByRole("link", { name: "Volver" }).click();
  await page.waitForURL("**/solicitud/para-quien");
  await page.getByRole("link", { name: "Volver" }).click();
  await page.waitForURL(`**/grupos/${BREZO}`);
});

test("reloading halfway keeps everything, and the application resumes where it was left", async ({ page }) => {
  await startApplication(page);
  await next(page);
  await fillName(page);
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  await setMay14th2014(page);
  // Each change is written to the device; reloading once it is there.
  await expect.poll(async () => ((await readDraft(page)) as { draft: { member: { birthDate?: string } } }).draft.member.birthDate).toBe("2014-05-14");
  await page.reload();
  await expect.poll(() => wheelValue(page, "Día")).toBe("14");
  await expect.poll(() => wheelValue(page, "Mes")).toBe("mayo");
  await expect.poll(() => wheelValue(page, "Año")).toBe("2014");
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  await sayImMother(page);
  await page.reload();
  await expect(page.getByText("Madre · Eres tú")).toBeVisible();

  // Closing and coming back: from Inicio, and from «Pedir plaza» of the same group.
  await page.goto("/inicio");
  await page.getByRole("link", { name: "Seguir con la solicitud" }).click();
  await page.waitForURL("**/solicitud/tutores");
  await page.goto(`/grupos/${BREZO}`);
  await page.getByRole("link", { name: "Pedir plaza" }).click();
  await page.waitForURL("**/solicitud/tutores");
  await expect(page.getByText("Madre · Eres tú")).toBeVisible();
});

test("the pencils of 13 go to 09 and 11 and come back", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/revisar", member: NORA, guardians: NORA_GUARDIANS });
  await page.goto("/solicitud/revisar");
  await page.getByRole("button", { name: "Editar los datos de Nora" }).click();
  await page.waitForURL("**/solicitud/nombre?volver=revisar");
  await page.getByLabel("Nombre", { exact: true }).fill("Noa");
  await next(page);
  await page.waitForURL("**/solicitud/fecha?volver=revisar");
  await next(page);
  await page.waitForURL("**/solicitud/revisar");
  await expect(page.locator("#review-member")).toContainText("Noa");

  await page.getByRole("button", { name: "Editar quién cuida de Noa" }).click();
  await page.waitForURL("**/solicitud/tutores?volver=revisar");
  await page.getByRole("button", { name: "Editar a Sergio" }).click();
  await page.getByRole("radio", { name: "Tutor legal" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL("**/solicitud/tutores?volver=revisar");
  await next(page);
  await page.waitForURL("**/solicitud/revisar");
  await expect(page.getByText("Tutor legal")).toBeVisible();
});

test("pressing «Enviar» twice sends one application", async ({ page }) => {
  await reachReview(page);
  const submits: string[] = [];
  page.on("request", (r) => r.url().endsWith("/submit") && submits.push(r.url()));
  await page.getByRole("button", { name: "Enviar solicitud" }).dblclick();
  await page.waitForURL("**/solicitud/enviada");
  expect(submits).toHaveLength(1);
  expect((await listApplications(page)).enrollments).toHaveLength(1);
});

test.describe("an answer lost on the way", () => {
  // With a service worker registered, WebKit does not let Playwright intercept the page's requests.
  test.use({ serviceWorkers: "block" });

  test("sending again after the answer was lost on the way makes one application", async ({ page }) => {
    await reachReview(page);
    // The server receives it, but the answer never reaches the phone.
    let lost = false;
    await page.route("**/submit", async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch();
      await route.abort("failed");
    });
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    await expect(page.locator('main [role="alert"]')).toHaveText("No hay conexión. Cuando vuelva, inténtalo otra vez.");
    // It did arrive: sending again must not make another one.
    expect((await listApplications(page)).enrollments.map((e) => e.status)).toEqual(["submitted"]);
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    await page.waitForURL("**/solicitud/enviada");
    const mine = await listApplications(page);
    expect(mine.enrollments.map((e) => e.status)).toEqual(["submitted"]);
  });
});

test("14 has no going back, and reloading it shows the same from the server", async ({ page }) => {
  await reachReview(page);
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await page.waitForURL("**/solicitud/enviada");
  await expect(page.getByRole("link", { name: "Volver" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Decide la coordinación de Tropa")).toBeVisible();
  await expect(page.getByText("Hoy", { exact: true })).toBeVisible();
  // Back in the browser: the form is gone with the draft.
  await page.goBack();
  await page.waitForURL("**/inicio");
});

test("14 for the waiting list says so, from the data", async ({ page }) => {
  await sentApplication(page, { name: "Leo", surnames: "Prueba Sintética", birthDate: "2023-01-01" });
  await page.goto("/solicitud/enviada");
  await expect(page.getByText("En lista de espera")).toBeVisible();
  await expect(page.getByText("Decide la coordinación del grupo")).toBeVisible();
  await expect(page.getByText("Lista de espera", { exact: true })).toBeVisible();
});

test("without an application in progress, the steps go to Inicio", async ({ page }) => {
  for (const step of ["para-quien", "nombre", "fecha", "tutores", "persona", "revisar"]) {
    await page.goto(`/solicitud/${step}`);
    await page.waitForURL("**/inicio");
  }
});

test("a group with enrollment closed does not let an application start", async ({ page }) => {
  await page.goto(`/solicitud/nueva?grupo=${BREZO_ALTO}`);
  await expect(page.getByText("Ahora no se puede pedir plaza en este grupo.", { exact: false })).toBeVisible();
  expect(await readDraft(page)).toBeUndefined();
});

test("closing the session erases the draft from the device", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/tutores", member: NORA });
  expect(await readDraft(page)).toBeDefined();
  await page.goto("/simulador");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  expect(await readDraft(page)).toBeUndefined();
});

test("slow, failing and offline", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/nombre" });
  await page.goto("/solicitud/nombre");
  await fillName(page);

  await setScenario(page, "lento");
  await next(page);
  await expect(page.getByRole("button", { name: "Un momento…" })).toHaveAttribute("aria-busy", "true");
  await page.waitForURL("**/solicitud/fecha", { timeout: 15_000 });
  await expect.poll(() => wheelValue(page, "Año"), { timeout: 15_000 }).toBe("2016");

  await setScenario(page, "error");
  await next(page);
  await expect(page.locator('main [role="alert"]')).toHaveText("Algo ha fallado por nuestra parte. Inténtalo otra vez en un momento.");
  await expect(page).toHaveURL(/\/solicitud\/fecha$/);

  // A step that cannot load (here, confirming the session fails) says so and lets try again.
  await page.reload();
  await expect(page.locator('main [role="alert"]')).toHaveText("Algo ha fallado por nuestra parte. Inténtalo otra vez en un momento.");
  await setScenario(page, "normal");
  await page.getByRole("button", { name: "Intentarlo otra vez" }).click();
  await expect.poll(() => wheelValue(page, "Año")).toBe("2016");
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);

  // Without connection the draft stays on the device, and it carries on.
  await setScenario(page, "sin-conexion");
  await next(page);
  await page.waitForURL("**/solicitud/tutores");
  const kept = (await readDraft(page)) as { draft: { member: { birthDate?: string } } };
  expect(kept.draft.member.birthDate).toBe("2016-01-01");
  await setScenario(page, "normal");

  // And if the phone loses the connection, the screen says so.
  await page.context().setOffline(true);
  await expect(page.getByText("Sin conexión. Puedes seguir escribiendo", { exact: false })).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText("Sin conexión. Puedes seguir escribiendo", { exact: false })).toHaveCount(0);
});

test("only with the keyboard, from 08 to 14", async ({ page }) => {
  await startApplication(page);
  const press = async (key: string, times = 1) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };
  const tabTo = async (name: RegExp | string, role: "button" | "link" | "radio" | "textbox" | "slider" | "switch") => {
    const target = page.getByRole(role, { name });
    for (let i = 0; i < 30; i++) {
      if (await target.evaluate((e) => e === document.activeElement).catch(() => false)) return;
      await press("Tab");
    }
    throw new Error(`Could not reach ${String(name)}`);
  };
  await tabTo(/Mi hijo o hija/, "radio");
  await press("ArrowDown");
  await expect(page.getByRole("radio", { name: /Para mí/ })).toBeFocused();
  await press("ArrowUp");
  await tabTo("Seguir", "button");
  await press("Enter");
  await page.waitForURL("**/solicitud/nombre");
  await tabTo("Nombre", "textbox");
  await page.keyboard.type("Nora");
  await press("Tab");
  await page.keyboard.type("Vidal Molina");
  await press("Enter");
  await page.waitForURL("**/solicitud/fecha");
  await tabTo("Día", "slider");
  await press("ArrowRight", 13);
  await press("Tab");
  await press("ArrowRight", 4);
  await press("Tab");
  await press("ArrowLeft", 2);
  await expect.poll(() => wheelValue(page, "Año")).toBe("2014");
  await tabTo("Seguir", "button");
  await press("Enter");
  await page.waitForURL("**/solicitud/tutores");
  await tabTo("Decir qué eres de Nora", "button");
  await press("Enter");
  await page.waitForURL("**/solicitud/persona?n=yo");
  await tabTo("Madre", "radio");
  await press("Space");
  await tabTo("Guardar", "button");
  await press("Enter");
  await page.waitForURL("**/solicitud/tutores");
  await tabTo("Seguir", "button");
  await press("Enter");
  await page.waitForURL("**/solicitud/revisar");
  await tabTo("Enviar solicitud", "button");
  await press("Enter");
  await page.waitForURL("**/solicitud/enviada");
  await expect(page.getByRole("heading", { name: "Solicitud en marcha" })).toBeVisible();
});

test("axe finds nothing on 08 to 14", async ({ page }) => {
  const check = async () => {
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  };
  await seedDraft(page, { step: "/solicitud/para-quien", member: NORA, guardians: NORA_GUARDIANS });
  for (const step of ["para-quien", "nombre", "fecha", "tutores", "persona?n=nueva", "persona?n=yo", "revisar"]) {
    await page.goto(`/solicitud/${step}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await check();
  }
  await sentApplication(page);
  await page.goto("/solicitud/enviada");
  await expect(page.getByText("Solicitud en marcha")).toBeVisible();
  await check();
});

test("between steps it slides sideways, and with «reduce motion» it does not", async ({ page, browserName }) => {
  await seedDraft(page, { step: "/solicitud/nombre", member: NORA });
  await page.goto("/solicitud/nombre");
  test.skip(!(await page.evaluate(() => "startViewTransition" in document)), `${browserName} has no View Transitions`);
  const watch = () =>
    page.evaluate(() => {
      (window as { slid?: string[] }).slid = [];
      new MutationObserver(() => {
        const step = document.documentElement.dataset.step;
        if (step) (window as { slid?: string[] }).slid!.push(step);
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-step"] });
    });
  await watch();
  await next(page);
  await page.waitForURL("**/solicitud/fecha");
  expect(await page.evaluate(() => (window as { slid?: string[] }).slid)).toEqual(["forward"]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => ((window as { slid?: string[] }).slid = []));
  await page.getByRole("link", { name: "Volver" }).click();
  await page.waitForURL("**/solicitud/nombre");
  expect(await page.evaluate(() => (window as { slid?: string[] }).slid)).toEqual([]);
});
