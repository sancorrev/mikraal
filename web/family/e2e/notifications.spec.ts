import { expect, test, type Page } from "@playwright/test";
import { setScenario } from "./account-helpers";
import { problemsWith } from "./contract";
import { ANNOUNCEMENT, call, inside, MARIO, NORA, TROOP_NOTICE } from "./inside-helpers";

// Package 11, 34 of docs/diseno/app/propuestas. The phone is an invented one.

const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const box = (page: Page, name: string) => page.getByRole("checkbox", { name });
const how = "/avisos/como-te-avisamos";
const RECORD = `/familia/${MARIO}`;

/** Every call that matters here, with what it carried. */
function calls(page: Page) {
  const made: { what: string; body: unknown }[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname.replace("/fake", "");
    if (r.method() !== "GET" && /devices|preferences|dev\/phone/.test(path)) made.push({ what: `${r.method()} ${path.replace(/devices\/.*/, "devices/id")}`, body: r.postDataJSON() });
  });
  return made;
}
const asks = (made: ReturnType<typeof calls>) => made.filter((c) => (c.body as { does?: string } | null)?.does === "ask").length;

/** A change of data, the shortest sending there is. */
async function sendSomething(page: Page) {
  await page.goto(`${RECORD}/datos/cambiar`);
  await page.getByLabel(/Teléfono/).fill("600 000 009");
  await page.getByRole("button", { name: "Enviar el cambio" }).click();
  await expect(title(page, "Enviado")).toBeVisible();
}

test("nothing asks for the permission on opening, and the question comes after the first sending, once", async ({ page }) => {
  await inside(page, "movil-sin-activar");
  const made = calls(page);
  for (const place of ["/inicio", "/avisos", "/familia"]) {
    await page.goto(place);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  await sendSomething(page);
  expect(asks(made)).toBe(0);
  await page.getByRole("button", { name: "Ver la ficha" }).click();
  await expect(title(page, "¿Te avisamos en el móvil?")).toBeVisible();
  await expect(page.getByText("Ya está enviado")).toBeVisible();
  // «Ahora no» spends nothing, and takes them where they were going.
  await page.getByRole("button", { name: "Ahora no" }).click();
  await expect(page).toHaveURL(new RegExp(`${RECORD}$`));
  expect(asks(made)).toBe(0);
  expect(made.filter((c) => c.what.includes("devices"))).toEqual([]);
  await page.goto(how);
  await expect(page.getByRole("button", { name: "Activar en este móvil" })).toBeVisible();
});

test("turning it on registers the phone once, and signing out removes it before closing", async ({ page }) => {
  await inside(page, "movil-sin-activar");
  const made = calls(page);
  await page.goto(how);
  await page.getByRole("button", { name: "Activar en este móvil" }).dblclick();
  await expect(page.getByText("Avisos activos en este móvil")).toBeVisible();
  expect(asks(made)).toBe(1);
  const registered = made.filter((c) => c.what === "PUT /v1/family/devices/id");
  expect(registered).toHaveLength(1);
  expect(problemsWith("DeviceRegistration", registered[0]!.body)).toEqual([]);
  // Nothing of the subscription nor of the account stays where a script can read it.
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(kept).toContain("mikraal-phone");
  expect(kept).not.toMatch(/fcm\.googleapis|invented|carla|0193f1a0-0000-7000-8000/i);
  // Opening the app again renews it.
  await page.reload();
  await expect.poll(() => made.filter((c) => c.what === "PUT /v1/family/devices/id").length).toBe(2);

  const order: string[] = [];
  page.on("request", (r) => r.method() !== "GET" && order.push(`${r.method()} ${new URL(r.url()).pathname}`));
  await page.goto("/familia/cerrar-sesion");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/$/);
  const removed = order.findIndex((o) => o.startsWith("DELETE") && o.includes("devices"));
  expect(removed).toBeGreaterThanOrEqual(0);
  expect(removed).toBeLessThan(order.findIndex((o) => o.endsWith("sign-out")));
  expect(await page.evaluate(() => localStorage.getItem("mikraal-phone"))).toBeNull();
});

test("if the person says no to the browser, it says how to change it and that the rest still works", async ({ page }) => {
  await inside(page, "movil-dice-no");
  await page.goto(how);
  await page.getByRole("button", { name: "Activar en este móvil" }).click();
  await expect(title(page, "Este móvil tiene los avisos bloqueados")).toBeVisible();
  await expect(page.getByText("Te seguimos escribiendo por correo")).toBeVisible();
  await page.getByRole("button", { name: "Volver a Avisos" }).click();
  await page.getByRole("link", { name: /^Tropa/ }).click();
  await expect(title(page, "Tropa")).toBeVisible();
});

test("without a key there is no «Activar» that cannot work", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto(how);
  await expect(page.getByRole("heading", { name: "Por ahora avisamos por correo" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Activar/ })).toHaveCount(0);
  await page.goto("/avisos/activar");
  await expect(page).toHaveURL(new RegExp(`${how}$`));
});

test("it never says that everything arrives by email if the person took one off", async ({ page }) => {
  await inside(page, "movil-sin-correo");
  await page.goto(how);
  await expect(page.getByText("Has quitado el correo de «Avisos y tablón».", { exact: false })).toBeVisible();
  await expect(page.getByText("De momento te llegan por correo.")).toHaveCount(0);
  await box(page, "Avisos y tablón: Correo").click();
  await expect(page.getByText("De momento te llegan por correo.")).toBeVisible();
  await box(page, "Recordatorios: Correo").click();
  await expect(page.getByText("Has quitado el correo de «Recordatorios».", { exact: false })).toBeVisible();
  await page.goto("/avisos/activar");
  await expect(title(page, "¿Te avisamos en el móvil?")).toBeVisible();
  await expect(page.getByText("El correo te llega igual")).toHaveCount(0);
});

test("each press is saved with only its type, and stays", async ({ page }) => {
  await inside(page, "movil-con-preferencias");
  const made = calls(page);
  await page.goto(how);
  await box(page, "Avisos y tablón: Móvil").click();
  await box(page, "Lo que te piden: Correo").click();
  await box(page, "Recordatorios: Móvil").click();
  await expect.poll(() => made.filter((c) => c.what.includes("preferences")).length).toBe(3);
  const saved = made.filter((c) => c.what.includes("preferences")).map((c) => c.body);
  expect(saved).toEqual([
    { preferences: [{ type: "notices", push: false, email: true }] },
    { preferences: [{ type: "requests", push: true, email: false }] },
    { preferences: [{ type: "reminders", push: true, email: false }] },
  ]);
  for (const body of saved) expect(problemsWith("NotificationPreferencesChange", body)).toEqual([]);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(box(page, "Avisos y tablón: Móvil")).not.toBeChecked();
  await expect(box(page, "Lo que te piden: Correo")).not.toBeChecked();
  await expect(box(page, "Recordatorios: Móvil")).toBeChecked();
  expect(problemsWith("NotificationPreferences", await call(page, "GET", "/v1/family/notification-preferences"))).toEqual([]);
});

test("the last channel cannot be taken off, except for reminders", async ({ page }) => {
  await inside(page, "movil-con-preferencias");
  const made = calls(page);
  await page.goto(how);
  await box(page, "Cambios en su ficha: Correo").click();
  await expect(page.getByRole("status").filter({ hasText: "Aquí tiene que quedar uno. Marca «Móvil» si quieres quitar el correo." })).toBeVisible();
  await expect(box(page, "Cambios en su ficha: Correo")).toBeChecked();
  expect(made.filter((c) => c.what.includes("preferences"))).toEqual([]);
  await expect(box(page, "Recordatorios: Móvil")).not.toBeChecked();
  await expect(box(page, "Recordatorios: Correo")).not.toBeChecked();
});

test("if it cannot be saved, it says so and shows what the server has", async ({ page, context }) => {
  await inside(page, "movil-con-preferencias");
  await page.goto(how);
  await expect(box(page, "Avisos y tablón: Móvil")).toBeChecked();
  await page.route("**/notification-preferences", (route) => (route.request().method() === "PUT" ? route.fulfill({ status: 503, json: { code: "unavailable" } }) : route.fallback()));
  await box(page, "Avisos y tablón: Móvil").click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await expect(box(page, "Avisos y tablón: Móvil")).toBeChecked();
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Para cambiar esto hace falta internet.")).toBeVisible();
  await box(page, "Avisos y tablón: Correo").click({ force: true });
  await expect(box(page, "Avisos y tablón: Correo")).toBeChecked();
});

test("it opens from Avisos and from «Tu cuenta», and goes back to each", async ({ page }) => {
  await inside(page, "movil-con-preferencias");
  for (const place of ["/avisos", "/familia"]) {
    await page.goto(place);
    await page.getByRole("link", { name: /Cómo te avisamos/ }).click();
    await expect(title(page, "Cómo te avisamos")).toBeVisible();
    await page.getByRole("link", { name: "Volver" }).click();
    await expect(page).toHaveURL(new RegExp(`${place}$`));
  }
});

test("a notification opens the right screen, and leaves nothing in between", async ({ page }) => {
  await inside(page, "avisos");
  const group = (await call<{ activeGroupId: string }>(page, "GET", "/v1/accounts/me/contexts")).activeGroupId;
  const places: [string, RegExp][] = [
    [`screen=notice&referenceId=${TROOP_NOTICE}`, new RegExp(`/avisos/${TROOP_NOTICE}$`)],
    [`screen=announcement&referenceId=${ANNOUNCEMENT}`, new RegExp(`/avisos/tablon/${ANNOUNCEMENT}$`)],
    [`screen=child&referenceId=${NORA}`, new RegExp(`/familia/${NORA}$`)],
    ["screen=home", /\/inicio$/],
    ["screen=https://example.com", /\/inicio$/],
  ];
  for (const [said, place] of places) {
    await page.goto("about:blank");
    await page.goto(`/abrir#groupId=${group}&${said}`);
    await expect(page).toHaveURL(place);
    await expect(page.getByRole("heading").first()).toBeVisible();
  }
});

test("of another group, it says so and changes only when they press", async ({ page }) => {
  await inside(page, "varios-grupos");
  await page.goto("/inicio");
  await page.getByRole("button", { name: /Brezo 214/ }).click();
  await expect(title(page, "Hola, Carla")).toBeVisible();
  const { activeGroupId, contexts } = await call<{ activeGroupId: string; contexts: { groupId: string }[] }>(page, "GET", "/v1/accounts/me/contexts");
  const other = contexts.find((c) => c.groupId !== activeGroupId)!.groupId;
  const active = async () => (await call<{ activeGroupId: string }>(page, "GET", "/v1/accounts/me/contexts")).activeGroupId;
  await page.goto(`/abrir#screen=home&groupId=${other}`);
  await expect(title(page, "Es de otro grupo")).toBeVisible();
  expect(await active()).toBe(activeGroupId);
  await setScenario(page, "error");
  await page.getByRole("button", { name: /^Abrir/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await setScenario(page, "normal");
  await page.getByRole("button", { name: /^Abrir/ }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  expect(await active()).toBe(other);
});
