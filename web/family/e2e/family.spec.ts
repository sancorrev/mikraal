import { expect, test, type Page } from "@playwright/test";
import { setScenario } from "./account-helpers";
import { CARLA, readDraft, seedDraft, SERGIO } from "./application-helpers";
import { ANA, documents, inside, LUIS, NORA, SOFIA_PRIETO, call } from "./inside-helpers";

// Packages 02 and 03: Familia, the account, the sessions, the active group and one's own record (20, 21, 23 and 16).

const sendsTo = (page: Page, method: string, part: string) => {
  const sent: string[] = [];
  page.on("request", (r) => r.method() === method && r.url().includes(part) && sent.push(r.postData() ?? ""));
  return sent;
};

test.describe("20 · the children", () => {
  test("each card says how the documents are, as the server counts them, and opens the record", async ({ page }) => {
    await inside(page, "familia");
    await page.goto("/familia");
    await expect(page.getByRole("link", { name: /Nora Tropa 3 de 4 documentos al día Te toca 1 cosa/ })).toBeVisible();
    await page.getByRole("link", { name: /Mario Manada 1 de 4 documentos al día Te tocan 2 cosas/ }).click();
    await expect(page.getByRole("heading", { name: "Quién cuida de Mario" })).toBeVisible();
  });

  test("if the documents did not load it says so, never that they are up to date", async ({ page }) => {
    await inside(page, "familia");
    await page.route("**/family/children", async (route) => {
      const answer = await route.fetch();
      const { children } = (await answer.json()) as { children: { documents?: unknown }[] };
      await route.fulfill({ response: answer, json: { children: children.map(({ documents: _, ...c }) => c), unavailable: ["documents"] } });
    });
    await page.goto("/familia");
    await expect(page.getByText("No ha cargado cómo están sus documentos.")).toHaveCount(2);
    await expect(page.getByText("al día")).toHaveCount(0);
    await expect(page.getByText(/Te toca/)).toHaveCount(0);
    await page.unroute("**/family/children");
    await page.getByRole("button", { name: "Volver a cargar" }).click();
    await expect(page.getByText("3 de 4 documentos al día")).toBeVisible();
  });

  test("without the right to see the record: who decides, without the reason, and nothing to press", async ({ page }) => {
    await inside(page, "sin-permiso", SERGIO);
    await page.goto("/familia");
    await expect(page.getByText("No puedes ver su ficha. Lo gestiona la coordinación del grupo.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Mario/ })).toHaveCount(0);
  });
});

test.describe("20 · your details", () => {
  test("name, surnames and phone are saved with «Guardar», once, and seen on going back", async ({ page }) => {
    await inside(page, "familia");
    const sent = sendsTo(page, "PATCH", "/accounts/me");
    await page.goto("/familia");
    await page.getByRole("link", { name: /Tu nombre e idioma/ }).click();
    await page.getByLabel("Nombre").fill("  Carla María ");
    await page.getByLabel("Móvil").fill("600 111 222");
    await page.getByRole("button", { name: "Guardar" }).dblclick();
    await page.waitForURL("**/familia");
    await expect(page.getByRole("link", { name: /Carla María Molina Ruiz · Castellano/ })).toBeVisible();
    expect(sent.map((b) => JSON.parse(b))).toEqual([{ name: "Carla María", surnames: CARLA.surnames, phone: "600 111 222" }]);
    // The server has it: it is there again after loading everything.
    await page.goto("/familia/mis-datos");
    await expect(page.getByLabel("Móvil")).toHaveValue("600 111 222");
    // The contract has no way to take a phone away, so it is not said to be done.
    await page.getByLabel("Móvil").fill("");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByLabel("Móvil")).toHaveAttribute("aria-invalid", "true");
    expect(sent).toHaveLength(1);
  });

  test("what is missing is said in its field, and nothing is sent", async ({ page }) => {
    await inside(page, "familia");
    const sent = sendsTo(page, "PATCH", "/accounts/me");
    await page.goto("/familia/mis-datos");
    await page.getByLabel("Nombre").fill(" ");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByLabel("Nombre")).toHaveAttribute("aria-invalid", "true");
    expect(sent).toEqual([]);
  });

  test("the language changes when it is pressed, without «Guardar», and what was being written stays", async ({ page }) => {
    await inside(page, "familia");
    const sent = sendsTo(page, "PATCH", "/accounts/me");
    await page.goto("/familia/mis-datos");
    await page.getByLabel("Nombre").fill("Carla María");
    await page.getByRole("radio", { name: "Euskara" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-locale", "eu-ES");
    await expect.poll(() => sent.map((b) => JSON.parse(b))).toEqual([{ language: "eu-ES" }]);
    await expect(page.getByRole("radio", { name: "Euskara" })).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("input").first()).toHaveValue("Carla María");
    await expect.poll(async () => (await call<{ account: { language: string } }>(page, "GET", "/v1/access/state")).account.language).toBe("eu-ES");
  });

  test("a language that could not be saved goes back to the one there was, and it says so", async ({ page }) => {
    await inside(page, "familia");
    await page.goto("/familia/mis-datos");
    await expect(page.getByLabel("Nombre")).toBeVisible();
    await setScenario(page, "error");
    await page.getByRole("radio", { name: "Català" }).click();
    await expect(page.getByText("No hemos podido guardar el idioma", { exact: false })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Castellano" })).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-locale", "es-ES");
  });

  test("without a connection nothing is sent", async ({ page, context }) => {
    await inside(page, "familia");
    const sent = sendsTo(page, "PATCH", "/accounts/me");
    await page.goto("/familia/mis-datos");
    await expect(page.getByLabel("Nombre")).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText("Sin conexión. Para guardar los cambios hace falta internet.")).toBeVisible();
    await page.getByRole("button", { name: "Guardar" }).click({ force: true });
    await page.getByLabel("Nombre").press("Enter");
    expect(sent).toEqual([]);
  });
});

test.describe("21 · the sessions", () => {
  test("«Solo aquí» comes chosen; it closes this one and deletes what was on the device", async ({ page }) => {
    await inside(page, "familia");
    await seedDraft(page, { step: "/solicitud/fecha", member: { name: "Leo", surnames: "Inventado" } });
    const sent = sendsTo(page, "POST", "/sign-out");
    await page.goto("/familia");
    await page.getByRole("link", { name: /Seguridad/ }).click();
    // Changing the password needs the backend (S251): there is no button that does nothing.
    await expect(page.getByText("Contraseña")).toHaveCount(0);
    await page.getByRole("link", { name: "Cerrar sesión" }).click();
    await expect(page.getByRole("radio", { name: /Solo aquí/ })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Cerrar sesión" }).dblclick();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    expect(sent).toHaveLength(1);
    expect(await readDraft(page)).toBeFalsy();
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    // Going back shows nothing of what there was.
    await page.goBack();
    await expect(page.getByText("Nora")).toHaveCount(0);
  });

  test("everywhere, with the keyboard", async ({ page }) => {
    await inside(page, "familia");
    await page.goto("/familia/cerrar-sesion");
    await page.getByRole("radio", { name: /Solo aquí/ }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: /En todos/ })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    // Which one it asks the server for is seen in e2e-real: the fake server has only one session.
    await page.goto("/familia");
    await page.waitForURL(/\/entrar\?volver=%2Ffamilia$/);
  });

  test("if it cannot be closed, it says so and stays", async ({ page }) => {
    await inside(page, "familia");
    await page.goto("/familia/cerrar-sesion");
    await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
    await setScenario(page, "error");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page.getByText("Algo ha fallado por nuestra parte", { exact: false })).toBeVisible();
    await expect(page).toHaveURL(/cerrar-sesion$/);
  });
});

test.describe("23 · the active group", () => {
  test("choosing the open one only closes; another one leaves nothing of the previous on screen", async ({ page }) => {
    await inside(page, "varios-grupos");
    await page.goto("/familia");
    await page.getByRole("button", { name: /Brezo 214/ }).click();
    await expect(page.getByText("Nora")).toBeVisible();
    const sent = sendsTo(page, "PUT", "/session/context");
    await page.getByRole("link", { name: /Cambiar/ }).click();
    await expect(page.getByRole("button", { name: /Brezo 214 Lo tienes abierto/ })).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: /Brezo 214/ }).click();
    await page.waitForURL("**/familia");
    expect(sent).toEqual([]);
    await page.getByRole("link", { name: /Cambiar/ }).click();
    // The new group's take long: until they come, nobody of the previous one is there.
    await page.route("**/fake/v1/family/children", async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.getByRole("button", { name: /Brezo Alto 61/ }).click();
    await expect(page.getByRole("link", { name: /Brezo Alto 61 Cambiar/ })).toBeVisible();
    await expect(page.getByText("Nora")).toHaveCount(0);
    await expect(page.getByText("Mario")).toBeVisible();
    await expect(page.getByText("Nora")).toHaveCount(0);
    expect(sent).toHaveLength(1);
    // Not by its address either: it is another group's.
    await page.goto(`/familia/${NORA}`);
    await expect(page.getByText("Esta ficha no está disponible.")).toBeVisible();
  });

  test("an older answer that comes late does not put the previous group's name over the new one's data", async ({ page }) => {
    await inside(page, "varios-grupos");
    await page.goto("/familia");
    await page.getByRole("button", { name: /Brezo 214/ }).click();
    await page.getByRole("link", { name: /Cambiar/ }).click();
    await expect(page.getByRole("button", { name: /Brezo Alto 61/ })).toBeVisible();
    // Coming back to the app asks for the groups again: the server answers before the change, and it arrives after it.
    let arrive = () => {};
    const held = new Promise<void>((r) => (arrive = r));
    let answered = () => {};
    const old = new Promise<void>((r) => (answered = r));
    await page.route("**/fake/v1/accounts/me/contexts", async (route) => {
      const response = await route.fetch();
      answered();
      await held;
      await route.fulfill({ response });
    });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await old;
    await page.getByRole("button", { name: /Brezo Alto 61/ }).click();
    await expect(page.getByRole("link", { name: /Brezo Alto 61 Cambiar/ })).toBeVisible();
    const late = page.waitForResponse("**/fake/v1/accounts/me/contexts");
    arrive();
    await (await late).finished();
    // Long enough for the page to have drawn it.
    await page.waitForTimeout(500);
    await expect(page.getByRole("link", { name: /Brezo Alto 61 Cambiar/ })).toBeVisible();
  });

  test("with only one group there is nothing to change", async ({ page }) => {
    await inside(page, "familia");
    await page.goto("/familia/grupo");
    await page.waitForURL("**/familia");
    await expect(page.getByRole("link", { name: /Cambiar/ })).toHaveCount(0);
  });
});

test.describe("16 and 20 · one's own record", () => {
  test("whoever only has theirs sees it in «Mi ficha», and decides who can act for them", async ({ page }) => {
    await inside(page, "titular", SOFIA_PRIETO);
    const sent = sendsTo(page, "PUT", "/authorizations/");
    await page.goto("/inicio");
    await page.getByRole("link", { name: "Mi ficha" }).click();
    await expect(page.getByText("Madre · Sin confirmar")).toBeVisible();
    await expect(page.getByText("Puede ver tu ficha, entregar documentos, firmar, pagar y recibir avisos")).toBeVisible();
    await expect(page.getByText("No puede entregar documentos, firmar ni pagar")).toBeVisible();
    await page.getByRole("link", { name: "Revisar y confirmar" }).click();
    await expect(page.getByRole("switch")).toHaveCount(5);
    // Picking up is not shown: nobody picks up an adult.
    await expect(page.getByText(/recog/i)).toHaveCount(0);
    await page.getByRole("switch", { name: "Pagar" }).click();
    await page.getByRole("button", { name: "Confirmar" }).dblclick();
    await expect(page.getByText(/Madre · Confirmado el/)).toBeVisible();
    await expect(page.getByText("No puede pagar")).toBeVisible();
    await expect(page.getByRole("link", { name: "Revisar y confirmar" })).toHaveCount(0);
    // But it goes back exactly as it was.
    expect(sent.map((b) => JSON.parse(b))).toEqual([{ rights: ["view", "documents", "sign", "notices", "pickup"] }]);
  });

  test("a right that was not there and is not shown is not given either", async ({ page }) => {
    await inside(page, "titular", SOFIA_PRIETO);
    const sent = sendsTo(page, "PUT", "/authorizations/");
    await page.goto(`/familia/yo/actuar/${LUIS}`);
    await page.getByRole("switch", { name: "Recibir avisos" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();
    await page.waitForURL(/\/familia(\/yo)?$/);
    expect(sent.map((b) => JSON.parse(b))).toEqual([{ rights: ["view"] }]);
  });

  test("with children, «Yo» is one more card, and one's documents are apart from theirs", async ({ page }) => {
    await inside(page, "titular-con-hijos");
    await page.goto("/familia");
    await expect(page.getByRole("link", { name: "Familia" })).toBeVisible();
    await page.getByRole("link", { name: /Yo Clan 3 de 4 documentos al día Te toca 1 cosa/ }).click();
    await page.waitForURL("**/familia/yo");
    await page.getByRole("link", { name: "Ver tus documentos" }).click();
    await expect(page.getByRole("heading", { name: "Tus documentos" })).toBeVisible();
    await page.getByRole("link", { name: /Tarjeta sanitaria/ }).click();
    await expect(page.getByText("Tú y quien puede ver tu ficha")).toBeVisible();
    await page.goto(documents("yo"));
    await page.getByRole("link", { name: /Derechos de imagen/ }).click();
    await page.getByRole("radio", { name: "Sí, autorizo" }).click();
    await page.getByRole("button", { name: "Firmar" }).click();
    await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
    await page.goto("/familia");
    await expect(page.getByRole("link", { name: /Yo Clan 4 de 4 documentos al día Ver mi ficha/ })).toBeVisible();
  });

  test("somebody without a record of their own does not have one by its address", async ({ page }) => {
    await inside(page, "familia");
    await page.goto("/familia/yo");
    await expect(page.getByText("Esta ficha no está disponible.")).toBeVisible();
    await page.goto(`/familia/yo/actuar/${ANA}`);
    await expect(page.getByText("Esta persona ya no puede actuar por ti.")).toBeVisible();
  });
});
