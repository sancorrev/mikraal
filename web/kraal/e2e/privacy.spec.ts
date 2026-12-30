import { expect, test } from "@playwright/test";
import { chooseFilter, open, SCREEN_NAMES, SCREENS, waiting, watchForLeaks } from "./helpers";

test("no page or answer can be kept in a cache", async ({ request }) => {
  for (const path of [...SCREEN_NAMES.map((n) => SCREENS[n].path), "/fake/v1/accounts/me", "/fake/v1/kraal/summary"]) {
    expect((await request.get(path)).headers()["cache-control"], path).toContain("no-store");
  }
});

test("nothing personal stays in the browser or in the addresses, and nothing goes to other sites", async ({ page, baseURL }) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  await open(page, "solicitudes");
  await page.getByRole("button", { name: /Lucía Herrero/ }).click();
  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.getByRole("textbox", { name: "Motivo" }).fill("Motivo de prueba");
  await page.getByRole("button", { name: "Rechazar cambio" }).click();
  await open(page, "censo");

  const kept = await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    caches: (await caches.keys()).length,
    cookies: document.cookie,
  }));
  expect(kept).toEqual({ local: 0, session: 0, databases: 0, caches: 0, cookies: "" });
  for (const url of [...urls, page.url()]) {
    expect(new URL(url).origin).toBe(new URL(baseURL!).origin);
    expect(decodeURIComponent(url)).not.toMatch(/Lucía|Herrero|Marta|Ibáñez|example\.com|Motivo/i);
  }
});

test("reviewing for real keeps nothing either: not in the browser, the addresses or the title of the tab", async ({ page, baseURL }) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  await open(page, "documentos");
  await waiting(page, "Lucía Herrero").click();
  await page.getByRole("button", { name: "Ver tarjeta.pdf" }).click();
  await expect(page.getByRole("img", { name: "Página 1 de tarjeta.pdf" })).toBeVisible();
  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.getByRole("textbox", { name: "Motivo" }).fill("Motivo de prueba");
  await page.getByRole("button", { name: "Rechazar documento" }).click();
  await expect(page.getByText(/^Rechazado/)).toBeVisible();

  const kept = await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    caches: (await caches.keys()).length,
  }));
  expect(kept).toEqual({ local: 0, session: 0, databases: 0, caches: 0 });
  expect(await page.title()).not.toMatch(/Lucía|Herrero|Tarjeta/);
  for (const url of [...urls.filter((one) => !one.startsWith("blob:")), page.url()]) {
    expect(new URL(url).origin).toBe(new URL(baseURL!).origin);
    expect(decodeURIComponent(url)).not.toMatch(/Lucía|Herrero|Marta|tarjeta|Motivo/i);
  }
});

test("a text that is being written is nowhere in the browser but on the screen", async ({ page }) => {
  const leaks = watchForLeaks(page, /Palabrejas|Zarzaparrilla|Derechos de imagen/);
  await open(page, "tipo-nuevo");
  await page.getByLabel("Nombre").fill("Zarzaparrilla");
  await open(page, "texto");
  await page.locator("main").getByRole("textbox").fill("Palabrejas sin publicar");
  await chooseFilter(page, "Idioma", "Catalán");
  await page.getByRole("navigation", { name: "Ruta" }).getByRole("link", { name: "Derechos de imagen" }).click();
  await page.getByRole("link", { name: "Escribir otra versión" }).click();
  await expect(page.locator("main").getByRole("textbox")).toHaveValue("Palabrejas sin publicar");
  expect(await leaks()).toEqual([]);
});

test("the addresses of the families, and whoever asks to be linked, are nowhere but on the screen", async ({ page }) => {
  const leaks = watchForLeaks(page, /zarzamora|rosa\.rey|javier\.herrero|Vega|Montes|Rosa|Campos|2019-04-18|Derechos de imagen/i);
  await open(page, "tutores");
  await page.getByLabel(/Buscar por nombre/).fill("montes");
  await page.getByRole("checkbox", { name: /Rosa Rey/ }).click();
  await page.getByRole("button", { name: "Invitar", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Correo de Rosa Rey").fill("zarzamora@example.com");
  await page.getByRole("dialog").getByRole("checkbox").click();
  await page.getByRole("dialog").getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText("Invitación enviada a Rosa Rey.")).toBeVisible();
  await open(page, "vinculos");
  await waiting(page, "Vega Montes Rey").click();
  await expect(page.getByText(/zarzamora@example\.com/)).toBeVisible();
  await page.getByRole("link", { name: "Abrir la ficha de Vega" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vega Montes Rey" })).toBeVisible();
  // Nor who answered what about the photos.
  await page.goto("/censo/0193f1a0-0000-7000-8000-0000000d0064");
  await expect(page.getByText("No autoriza: Derechos de imagen")).toBeVisible();
  expect(await leaks()).toEqual([]);
});
