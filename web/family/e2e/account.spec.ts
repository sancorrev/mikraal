import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { NextRequest } from "next/server";
import { config, proxy } from "../proxy";
import { dataSource } from "../lib/data-source";
import { CODE, DEMO_EMAIL, newEmail, reachDetails, recordRequests, setScenario, startSignUp } from "./account-helpers";

const PASSWORD = "botas con barro en el camino";

/** The app's messages. Next's route announcer is also an alert, so it is left out. */
const notice = (page: Page) => page.locator('main [role="alert"]');

async function fillSignUp(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
}

test.describe("whole sign-up, as on the screens", () => {
  test("01 → 03 → 04 → 05 → 06, without the password ever leaving the browser", async ({ page }) => {
    const sent = recordRequests(page);
    const email = newEmail();
    await page.goto("/");
    await page.getByRole("link", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta$/);
    await expect(page.getByRole("img", { name: "Paso 1 de 3" })).toBeVisible();

    // Both boxes start empty, and without them the button does nothing.
    await fillSignUp(page, email);
    const disabled = page.getByRole("button", { name: "Marca las dos casillas" });
    await expect(disabled).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Tengo 18 años o más" })).toHaveAttribute("aria-checked", "false");
    await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
    await expect(disabled).toBeDisabled();
    await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/);
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole("img", { name: "Paso 2 de 3" })).toBeVisible();
    await expect(page.getByLabel("Código de seis cifras")).toBeFocused();
    await page.getByLabel("Código de seis cifras").fill(CODE);

    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
    await page.getByLabel("Nombre").fill("Nora");
    await page.getByLabel("Apellidos").fill("Prueba Sintética");
    await page.getByLabel("Móvil").fill("600 000 000");
    await page.getByRole("button", { name: "Seguir" }).click();
    await expect(page).toHaveURL(/\/buscar-grupo$/);

    for (const r of sent) {
      expect(r.body).not.toContain(PASSWORD);
      expect(r.url).not.toContain(PASSWORD);
      expect(r.url).not.toContain(encodeURIComponent(email));
    }
  });

  test("a password under 12 characters is explained on the field", async ({ page }) => {
    await page.goto("/crear-cuenta");
    await fillSignUp(page, newEmail(), "corta");
    await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
    await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    const field = page.getByLabel("Contraseña", { exact: true });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(notice(page)).toHaveText("Tiene que tener al menos 12 caracteres.");
    await expect(page).toHaveURL(/\/crear-cuenta$/);
  });

  test("an address that already has an account gets the same answer as a new one", async ({ page }) => {
    await page.goto("/crear-cuenta");
    await fillSignUp(page, DEMO_EMAIL);
    await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
    await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/);
    await expect(page.getByText(DEMO_EMAIL)).toBeVisible();
  });

  test("the password can be shown and hidden", async ({ page }) => {
    await page.goto("/crear-cuenta");
    const field = page.getByLabel("Contraseña", { exact: true });
    const eye = page.getByRole("button", { name: "Mostrar la contraseña" });
    await expect(field).toHaveAttribute("type", "password");
    await eye.click();
    await expect(field).toHaveAttribute("type", "text");
    await expect(eye).toHaveAttribute("aria-pressed", "true");
    await eye.click();
    await expect(field).toHaveAttribute("type", "password");
  });
});

test.describe("04 · code", () => {
  test("a wrong code says so on the field and lets you try again", async ({ page }) => {
    await page.goto("/");
    await startSignUp(page);
    await page.goto("/crear-cuenta/codigo");
    const code = page.getByLabel("Código de seis cifras");
    await code.fill("000000");
    await expect(code).toHaveAttribute("aria-invalid", "true");
    await expect(notice(page)).toContainText("Ese código no es el correcto");
    await code.fill(CODE);
    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  });

  test("only digits go in, six at most", async ({ page }) => {
    await page.goto("/");
    await startSignUp(page);
    await page.goto("/crear-cuenta/codigo");
    const code = page.getByLabel("Código de seis cifras");
    await expect(code).toBeFocused();
    await expect(code).toHaveAttribute("inputmode", "numeric");
    await expect(code).toHaveAttribute("autocomplete", "one-time-code");
    await code.pressSequentially("4a8 2");
    await expect(code).toHaveValue("482");
  });

  test("another code only after 45 s, and the server holds the same limit", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    await startSignUp(page);
    await page.goto("/crear-cuenta/codigo");
    await expect(page.getByText(/Otro código en 0:4[45]/)).toBeVisible();
    expect((await page.request.post("/fake/v1/access/resend")).status()).toBe(429);
    await page.clock.fastForward(46_000);
    await expect(page.getByRole("button", { name: "Enviar otro código" })).toBeVisible();
  });

  test("«Cambiar correo» goes back to 03 with the address written in", async ({ page }) => {
    const email = newEmail();
    await page.goto("/");
    await startSignUp(page, email);
    await page.goto("/crear-cuenta/codigo");
    await page.getByRole("link", { name: "Cambiar correo" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta$/);
    await expect(page.getByLabel("Correo")).toHaveValue(email);
  });

  test("closing the app and opening it again resumes at the code", async ({ page }) => {
    const email = newEmail();
    await page.goto("/");
    await startSignUp(page, email);
    await page.goto("/");
    await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/);
    await page.reload();
    await expect(page.getByText(email)).toBeVisible();
  });

  test("«Pegar el código» pastes it from the clipboard", async ({ page, context, browserName }) => {
    test.skip(browserName === "webkit", "Playwright's WebKit cannot grant clipboard reading; check on a real iPhone.");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await startSignUp(page);
    await page.goto("/crear-cuenta/codigo");
    await page.evaluate((c) => navigator.clipboard.writeText(`Tu código de mikraal es ${c}`), CODE);
    await page.getByRole("button", { name: "Pegar el código" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  });

  test("without a sign-up in progress it goes back to 03", async ({ page }) => {
    await page.goto("/crear-cuenta/codigo");
    await expect(page).toHaveURL(/\/crear-cuenta$/);
  });
});

test.describe("05 · your details", () => {
  test("name and surnames are needed; a phone has at least 9 digits", async ({ page }) => {
    await page.goto("/");
    await reachDetails(page);
    await page.goto("/crear-cuenta/tus-datos");
    await page.getByLabel("Móvil").fill("12");
    await page.getByRole("button", { name: "Seguir" }).click();
    await expect(page.getByLabel("Nombre")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Apellidos")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Escribe el móvil con al menos 9 cifras.")).toBeVisible();
    await expect(page).toHaveURL(/\/tus-datos$/);
  });

  test("the language applies at once, and the texts fall back to Spanish", async ({ page }) => {
    await page.goto("/");
    await reachDetails(page);
    await page.goto("/crear-cuenta/tus-datos");
    await page.getByLabel("Nombre").fill("Nora");
    await page.getByRole("radio", { name: "Català" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-locale", "ca-ES");
    // No Catalan catalogue yet: the texts stay in Spanish, and so does the language screen readers use.
    await expect(page.locator("html")).toHaveAttribute("lang", "es-ES");
    await expect(page.getByRole("heading", { name: "¿Cómo te llamas?" })).toBeVisible();
    await expect(page.getByLabel("Nombre")).toHaveValue("Nora");
    // Arrow keys move the choice; only the chosen one is in the tab order.
    await page.getByRole("radio", { name: "Català" }).press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Valencià" })).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-locale", "ca-ES-valencia");
    await expect(page.getByRole("radio", { name: "Castellano" })).toHaveAttribute("tabindex", "-1");
  });

  test("without a verified email it goes back to where the person is", async ({ page }) => {
    await page.goto("/");
    await startSignUp(page);
    await page.goto("/crear-cuenta/tus-datos");
    await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/);
  });
});

test.describe("02 · sign in", () => {
  test("one message for a wrong pair, without saying which part failed", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(newEmail());
    await page.getByLabel("Contraseña", { exact: true }).fill("cualquier cosa");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(notice(page)).toHaveText("El correo o la contraseña no son correctos.");
    await expect(page.getByLabel("Correo")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Contraseña", { exact: true })).toHaveAttribute("aria-invalid", "true");
  });

  test("a known account goes in", async ({ page }) => {
    const sent = recordRequests(page);
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(DEMO_EMAIL);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/inicio$/);
    expect(sent.every((r) => !r.body.includes(PASSWORD))).toBe(true);
  });

  test("after five failures it asks to wait", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(newEmail());
    await page.getByLabel("Contraseña", { exact: true }).fill("cualquier cosa");
    for (let i = 0; i < 5; i++) {
      await Promise.all([page.waitForResponse(/sign-in/), page.getByRole("button", { name: "Entrar" }).click()]);
      await expect(notice(page)).toHaveText("El correo o la contraseña no son correctos.");
    }
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(notice(page)).toHaveText("Demasiados intentos. Espera unos minutos y vuelve a probar.");
  });

  test("links go to 03, the provisional recovery and back to the welcome", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByRole("link", { name: "He olvidado la contraseña" }).click();
    await expect(page.getByText("Aquí irá recuperar la contraseña")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.getByRole("link", { name: "Crear una cuenta" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.getByRole("link", { name: "Volver" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("loading, errors and no connection", () => {
  test("slow: the button says so, and pressing twice sends once", async ({ page }) => {
    await page.goto("/");
    await setScenario(page, "lento");
    const signUps: string[] = [];
    page.on("request", (r) => r.url().includes("/sign-up") && signUps.push(r.url()));
    await page.goto("/crear-cuenta");
    await fillSignUp(page, newEmail());
    await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
    await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
    const button = page.getByRole("button", { name: "Crear cuenta" });
    await button.dblclick();
    await expect(page.getByRole("button", { name: "Un momento…" })).toHaveAttribute("aria-busy", "true");
    await page.getByRole("button", { name: "Un momento…" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/, { timeout: 15_000 });
    expect(signUps).toHaveLength(1);
  });

  test("a server failure keeps what was written and says to try again", async ({ page }) => {
    await page.goto("/");
    await setScenario(page, "error");
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(DEMO_EMAIL);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(notice(page)).toHaveText("Algo ha fallado por nuestra parte. Inténtalo otra vez en un momento.");
    await expect(page.getByLabel("Correo")).toHaveValue(DEMO_EMAIL);
  });

  test("the fake adapter can also be offline", async ({ page }) => {
    await page.goto("/");
    await setScenario(page, "sin-conexion");
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(DEMO_EMAIL);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(notice(page)).toHaveText("No hay conexión. Cuando vuelva, inténtalo otra vez.");
  });

  test("offline the screen says so, and writing still works", async ({ page, context }) => {
    await page.goto("/crear-cuenta");
    await context.setOffline(true);
    await expect(page.getByText("Sin conexión. Puedes seguir escribiendo, pero para continuar hace falta internet.")).toBeVisible();
    await page.getByLabel("Correo").fill(DEMO_EMAIL);
    await context.setOffline(false);
    await expect(page.getByText("Sin conexión.", { exact: false })).toHaveCount(0);
  });
});

test.describe("phone realities", () => {
  test("on a short screen the action stays at the bottom and covers nothing at the end", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 560 });
    await page.goto("/crear-cuenta");
    const button = page.getByRole("button", { name: "Marca las dos casillas" });
    let box = (await button.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(560 - 28 + 1);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const legal = (await page.getByRole("link", { name: "cómo cuidamos tus datos" }).boundingBox())!;
    box = (await button.boundingBox())!;
    expect(legal.y + legal.height).toBeLessThanOrEqual(box.y);
  });

  test("the action rises above the iPhone keyboard", async ({ page }) => {
    await page.goto("/crear-cuenta");
    await page.waitForLoadState("networkidle");
    // What KeyboardInset writes when the keyboard covers 300 px.
    await page.evaluate(() => document.documentElement.style.setProperty("--teclado", "300px"));
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--teclado"))).toBe("300px");
    const box = (await page.getByRole("button", { name: "Marca las dos casillas" }).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(844 - 300);
  });

  test("the browser's back button follows the steps", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("link", { name: "Ya tengo cuenta" }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Tu grupo scout, en el bolsillo" })).toBeVisible();
  });

  test("nothing personal is kept in the browser or the address", async ({ page }) => {
    const email = newEmail();
    await page.goto("/crear-cuenta");
    await fillSignUp(page, email);
    await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
    await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/);
    expect(page.url()).not.toContain(email.split("@")[0]);
    const stored = await page.evaluate(async () => ({
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
      cookies: document.cookie,
      databases: (await indexedDB.databases?.())?.length ?? 0,
    }));
    for (const v of [stored.local, stored.session, stored.cookies]) {
      expect(v).not.toContain(email.split("@")[0]);
      expect(v).not.toContain(PASSWORD);
    }
    expect(stored.databases).toBe(0);
    // The session cookie cannot be read by JavaScript.
    const session = (await page.context().cookies()).find((c) => c.name === "mikraal-sesion-simulada");
    expect(session?.httpOnly).toBe(true);
  });
});

test("keyboard only: from the welcome to 04", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab"); // the mosaic's pause button
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Crear cuenta" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/crear-cuenta$/);
  await page.keyboard.press("Tab"); // back
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Correo")).toBeFocused();
  await page.keyboard.type(newEmail());
  await page.keyboard.press("Tab");
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Tab"); // show password
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.getByLabel("Correo").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/crear-cuenta\/codigo$/);
  await expect(page.getByLabel("Código de seis cifras")).toBeFocused();
  await page.keyboard.type(CODE);
  await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
});

test.describe("axe", () => {
  const screens: [string, (page: Page) => Promise<unknown>][] = [
    ["/entrar", async () => {}],
    ["/crear-cuenta", async () => {}],
    ["/crear-cuenta/codigo", (page) => startSignUp(page)],
    ["/crear-cuenta/tus-datos", (page) => reachDetails(page)],
  ];
  for (const [path, before] of screens) {
    test(`${path} has no violations`, async ({ page }) => {
      await page.goto("/");
      await before(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    });
  }
});

test.describe("configuration", () => {
  test("the fake data can never be turned on in production", () => {
    expect(() => dataSource({ MIKRAAL_DATA: "fake" })).toThrow(/production/);
    expect(() => dataSource({ MIKRAAL_DEPLOYMENT: "production", MIKRAAL_DATA: "fake" })).toThrow(/production/);
    expect(dataSource({})).toBe("api");
    expect(dataSource({ MIKRAAL_DEPLOYMENT: "local" })).toBe("fake");
    expect(dataSource({ MIKRAAL_DEPLOYMENT: "local", MIKRAAL_DATA: "api" })).toBe("api");
  });

  test("the server forwards the API to the backend it is told when running, and nothing without one", () => {
    const call = () => proxy(new NextRequest("http://localhost:3000/v1/family/groups?text=brezo"));
    const before = process.env.MIKRAAL_API_URL;
    try {
      delete process.env.MIKRAAL_API_URL;
      expect(call().status).toBe(503);
      process.env.MIKRAAL_API_URL = "http://backend.example.com:8080";
      expect(call().headers.get("x-middleware-rewrite")).toBe("http://backend.example.com:8080/v1/family/groups?text=brezo");
    } finally {
      if (before === undefined) delete process.env.MIKRAAL_API_URL;
      else process.env.MIKRAAL_API_URL = before;
    }
    // Only the API: no page of the app goes through it.
    expect(config.matcher).toBe("/v1/:path*");
  });
});
