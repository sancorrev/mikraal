import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { NextRequest } from "next/server";
import { config, proxy } from "../proxy";
import { dataSource } from "../lib/data-source";
import { backFromProvider, BREZO, DEMO_EMAIL, newEmail, reachDetails, recordRequests, setScenario, throughProvider } from "./account-helpers";

// Signing up and in with the invented data: the app's part. The provider is a pretend one; the real one's pages (02 to 04)
// are tested in e2e-real.

/** The app's messages. Next's route announcer is also an alert, so it is left out. */
const notice = (page: Page) => page.locator('main [role="alert"]');

test.describe("whole sign-up", () => {
  test("01 → provider → 05 → 06, with the two boxes in 05", async ({ page }) => {
    const email = newEmail();
    const sent = recordRequests(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await throughProvider(page, email);

    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
    await expect(page.getByRole("img", { name: "Paso 3 de 3" })).toBeVisible();
    await page.getByLabel("Nombre").fill("Nora");
    await page.getByLabel("Apellidos").fill("Prueba Sintética");
    await page.getByLabel("Móvil").fill("600 000 000");
    // Both boxes start empty, and without them the button does nothing.
    const disabled = page.getByRole("button", { name: "Marca las dos casillas" });
    await expect(disabled).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Tengo 18 años o más" })).toHaveAttribute("aria-checked", "false");
    await page.getByRole("checkbox", { name: "Tengo 18 años o más" }).click();
    await expect(disabled).toBeDisabled();
    await page.getByRole("checkbox", { name: "Acepto las condiciones de uso" }).click();
    await page.getByRole("button", { name: "Seguir" }).click();
    await expect(page).toHaveURL(/\/buscar-grupo$/);
    for (const r of sent) expect(r.url).not.toContain(encodeURIComponent(email));
  });

  test("closing the app and opening it again resumes at 05", async ({ page }) => {
    await page.goto("/");
    await backFromProvider(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Tengo 18 años o más" })).toBeVisible();
  });
});

test.describe("/entrar", () => {
  test("a known account goes in; an unknown one stays at the provider", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByRole("button", { name: "Entrar" }).click();
    await throughProvider(page, newEmail());
    await expect(notice(page)).toHaveText("No hay ninguna cuenta con ese correo.");
    await throughProvider(page, DEMO_EMAIL);
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test("the page the person was going to is where they end up, and never another site", async ({ page }) => {
    await page.goto(`/entrar?volver=/grupos/${BREZO}`);
    await page.getByRole("button", { name: "Entrar" }).click();
    await throughProvider(page, DEMO_EMAIL);
    await expect(page).toHaveURL(new RegExp(`/grupos/${BREZO}$`));

    await page.context().clearCookies();
    await page.goto("/entrar?volver=//evil.example.com");
    await page.getByRole("button", { name: "Entrar" }).click();
    await throughProvider(page, DEMO_EMAIL);
    await expect(page).toHaveURL(/localhost:\d+\/inicio$/);
  });

  test("the addresses of the pages that are now the provider's lead here", async ({ page }) => {
    for (const old of ["/crear-cuenta", "/crear-cuenta/codigo", "/recuperar"]) {
      await page.goto(old);
      await expect(page).toHaveURL(/\/entrar$/);
      await expect(page.getByRole("button", { name: "Crear una cuenta" })).toBeVisible();
    }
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

  test("without a session it goes to sign in, and comes back here afterwards", async ({ page }) => {
    await page.goto("/crear-cuenta/tus-datos");
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fcrear-cuenta%2Ftus-datos$/);
  });
});

test.describe("loading, errors and no connection", () => {
  test("slow: the button says so, and pressing twice leaves once", async ({ page }) => {
    await page.goto("/entrar");
    await setScenario(page, "lento");
    const starts: string[] = [];
    page.on("request", (r) => r.url().endsWith("/v1/session/sign-in") && starts.push(r.url()));
    await page.getByRole("button", { name: "Entrar" }).dblclick();
    await expect(page.getByRole("button", { name: "Un momento…" })).toHaveAttribute("aria-busy", "true");
    await page.getByRole("button", { name: "Un momento…" }).click();
    await expect(page).toHaveURL(/\/simulador\/proveedor/, { timeout: 15_000 });
    expect(starts).toHaveLength(1);
  });

  test("a server failure says to try again, from the welcome too", async ({ page }) => {
    await page.goto("/");
    await setScenario(page, "error");
    for (const [path, button] of [["/", "Ya tengo cuenta"], ["/entrar", "Entrar"]] as const) {
      await page.goto(path);
      await page.getByRole("button", { name: button }).click();
      await expect(notice(page)).toHaveText("Algo ha fallado por nuestra parte. Inténtalo otra vez en un momento.");
    }
  });

  test("the fake adapter can also be offline", async ({ page }) => {
    await page.goto("/");
    await setScenario(page, "sin-conexion");
    await page.goto("/entrar");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(notice(page)).toHaveText("No hay conexión. Cuando vuelva, inténtalo otra vez.");
  });

  test("offline the screen says so, and writing still works", async ({ page, context }) => {
    await page.goto("/");
    await reachDetails(page);
    await page.goto("/crear-cuenta/tus-datos");
    await context.setOffline(true);
    await expect(page.getByText("Sin conexión. Puedes seguir escribiendo, pero para continuar hace falta internet.")).toBeVisible();
    await page.getByLabel("Nombre").fill("Nora");
    await context.setOffline(false);
    await expect(page.getByText("Sin conexión.", { exact: false })).toHaveCount(0);
  });
});

test.describe("phone realities", () => {
  test("on a short screen the action stays at the bottom and covers nothing at the end", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 560 });
    await page.goto("/");
    await backFromProvider(page);
    await page.goto("/crear-cuenta/tus-datos");
    const button = page.getByRole("button", { name: "Marca las dos casillas" });
    let box = (await button.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(560 - 28 + 1);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const legal = (await page.getByRole("link", { name: "cómo cuidamos tus datos" }).boundingBox())!;
    box = (await button.boundingBox())!;
    expect(legal.y + legal.height).toBeLessThanOrEqual(box.y);
  });

  test("the action rises above the iPhone keyboard", async ({ page }) => {
    await page.goto("/");
    await backFromProvider(page);
    await page.goto("/crear-cuenta/tus-datos");
    await page.waitForLoadState("networkidle");
    // What KeyboardInset writes when the keyboard covers 300 px.
    await page.evaluate(() => document.documentElement.style.setProperty("--teclado", "300px"));
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--teclado"))).toBe("300px");
    const box = (await page.getByRole("button", { name: "Marca las dos casillas" }).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(844 - 300);
  });

  test("nothing personal is kept in the browser or the address", async ({ page }) => {
    const email = newEmail();
    await page.goto("/entrar");
    await page.getByRole("button", { name: "Crear una cuenta" }).click();
    await throughProvider(page, email);
    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
    const stored = await page.evaluate(async () => ({
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
      cookies: document.cookie,
      databases: (await indexedDB.databases?.())?.length ?? 0,
    }));
    for (const v of [stored.local, stored.session, stored.cookies]) expect(v).not.toContain(email.split("@")[0]);
    expect(stored.databases).toBe(0);
    // The session cookie cannot be read by JavaScript.
    const session = (await page.context().cookies()).find((c) => c.name === "mikraal-sesion-simulada");
    expect(session?.httpOnly).toBe(true);
  });
});

test("keyboard only: from the welcome to 06", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab"); // the mosaic's pause button
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Crear cuenta" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/simulador\/proveedor/);
  await page.keyboard.press("Tab");
  await page.keyboard.type(newEmail());
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  await expect(page.getByRole("checkbox", { name: "Tengo 18 años o más" })).toBeVisible();
  await page.keyboard.press("Tab"); // back
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Nombre")).toBeFocused();
  await page.keyboard.type("Nora");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Prueba Sintética");
  await page.keyboard.press("Tab"); // phone
  await page.keyboard.press("Tab"); // language
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.getByLabel("Nombre").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/buscar-grupo$/);
});

test.describe("axe", () => {
  const screens: [string, string, (page: Page) => Promise<unknown>][] = [
    ["/entrar", "/entrar", async () => {}],
    ["/crear-cuenta/tus-datos", "/crear-cuenta/tus-datos", (page) => reachDetails(page)],
    ["/crear-cuenta/tus-datos", "05 with the two boxes", (page) => backFromProvider(page)],
  ];
  for (const [path, name, before] of screens) {
    test(`${name} has no violations`, async ({ page }) => {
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
