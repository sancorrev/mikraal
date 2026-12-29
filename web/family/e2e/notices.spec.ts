import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { setScenario } from "./account-helpers";
import { problemsWith } from "./contract";
import { ANNOUNCEMENT, call, CUBS_NOTICE, inside, MARIO, NORA, SOFIA_PRIETO, TROOP_NOTICE, writtenDown } from "./inside-helpers";

// Package 11, 33 of docs/diseno/app/propuestas. The people and what they write are invented.

const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const bar = (page: Page) => page.getByRole("navigation", { name: "Principal" });
const camp = `/avisos/tablon/${ANNOUNCEMENT}`;
const group = (page: Page, board: Record<string, unknown>) => call(page, "POST", "/v1/dev/family", { board });
const seen = (page: Page) => call<{ version: number; read: boolean; confirmedAt?: string }>(page, "GET", `/v1/family/announcements/${ANNOUNCEMENT}`);

test("the answers of the fake server are as in the contract", async ({ page }) => {
  for (const [family, person] of [["avisos", undefined], ["avisos-cambiado", undefined], ["avisos-titular", SOFIA_PRIETO]] as const) {
    await inside(page, family, person);
    await page.goto("/avisos");
    await expect(title(page, "Avisos")).toBeVisible();
    expect(problemsWith("FamilyBoard", await call(page, "GET", "/v1/family/announcements"))).toEqual([]);
    expect(problemsWith("FamilyNotices", await call(page, "GET", "/v1/family/notices"))).toEqual([]);
    expect(problemsWith("FamilyAnnouncement", await seen(page))).toEqual([]);
    expect(problemsWith("FamilyNotice", await call(page, "GET", `/v1/family/notices/${TROOP_NOTICE}`))).toEqual([]);
    expect(problemsWith("FamilyHome", await call(page, "GET", "/v1/family/home"))).toEqual([]);
    await page.context().clearCookies();
  }
});

test("a notice is read, and the number of the bar goes down", async ({ page }) => {
  await inside(page, "avisos");
  const told: string[] = [];
  page.on("request", (r) => r.url().endsWith("/read") && told.push(r.url()));
  await page.goto("/avisos");
  await expect(page.getByText("Tienes 2 sin leer.")).toBeVisible();
  await expect(bar(page).getByRole("link", { name: "Avisos, 2 sin leer" })).toHaveAttribute("aria-current", "page");
  // Opening the list reads nothing.
  expect(told).toEqual([]);
  await link(page, /^Tropa Sin leer/).click();
  await expect(title(page, "Tropa")).toBeVisible();
  await expect(page.getByText("Terminamos a las 13:00")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect.poll(() => told.length).toBe(1);
  await link(page, "Volver a Avisos").click();
  await expect(page.getByText("Tienes 1 sin leer.")).toBeVisible();
  await expect(link(page, /^Tropa Leído/)).toBeVisible();
  await bar(page).getByRole("link", { name: "Familia" }).click();
  await expect(bar(page).getByRole("link", { name: "Avisos, 1 sin leer" })).toBeVisible();
});

test("the bar knows the number also when the app opens in Familia, and asks for it once", async ({ page }) => {
  await inside(page, "avisos");
  const asked: string[] = [];
  page.on("request", (r) => r.url().endsWith("/v1/family/home") && asked.push(r.url()));
  await page.goto("/familia");
  await expect(bar(page).getByRole("link", { name: "Avisos, 2 sin leer" })).toBeVisible();
  await link(page, /Tus datos/).click();
  await expect(title(page, "Tus datos")).toBeVisible();
  await page.goBack();
  await expect(bar(page).getByRole("link", { name: "Avisos, 2 sin leer" })).toBeVisible();
  expect(asked).toHaveLength(1);
});

test("the filter asks the server for one person, and says so when there is nothing", async ({ page }) => {
  await inside(page, "avisos-de-uno");
  const asked: string[] = [];
  page.on("request", (r) => /\/(notices|announcements)(\?|$)/.test(r.url()) && asked.push(new URL(r.url()).search));
  await page.goto("/avisos");
  await expect(link(page, /^Tropa/)).toBeVisible();
  await page.getByRole("radio", { name: "Mario" }).click();
  await expect(page.getByRole("heading", { name: "Nada para Mario" })).toBeVisible();
  // The bar still counts everybody's.
  await expect(bar(page).getByRole("link", { name: "Avisos, 1 sin leer" })).toBeVisible();
  await page.getByRole("button", { name: "Ver los de todos" }).click();
  await expect(link(page, /^Tropa/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Todos" })).toBeChecked();
  expect(asked.slice(0, 4)).toEqual(["", "", `?memberId=${MARIO}`, `?memberId=${MARIO}`]);
});

test("if one person's could not load, nobody else's is shown under their name", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto("/avisos");
  await expect(link(page, /^Tropa/)).toBeVisible();
  await setScenario(page, "error");
  await page.getByRole("radio", { name: "Mario" }).click();
  await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
  await expect(link(page, /^Tropa/)).toHaveCount(0);
  await setScenario(page, "normal");
  await page.getByRole("button", { name: "Volver a cargar" }).click();
  await expect(link(page, /^Manada/)).toBeVisible();
  await expect(link(page, /^Tropa/)).toHaveCount(0);
});

test("if the board fails, the notices are shown, it says what is missing and no number is made up", async ({ page }) => {
  await inside(page, "avisos");
  await page.route("**/v1/family/announcements", (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  await page.goto("/avisos");
  await expect(page.getByRole("heading", { name: "No han cargado el tablón" })).toBeVisible();
  await expect(link(page, /^Tropa/)).toBeVisible();
  await expect(page.getByText(/sin leer\./i)).toHaveCount(0);
  await expect(bar(page).getByRole("link", { name: "Avisos", exact: true })).toBeVisible();
});

test("what already passed comes on request, with the keyboard on it", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto("/avisos");
  await expect(page.getByText("Inicio de ronda")).toHaveCount(0);
  await page.getByRole("button", { name: "Ver los anteriores" }).click();
  await expect(link(page, /Inicio de ronda/)).toBeFocused();
});

test("the next page is asked for from the last one, and if it fails nothing is lost", async ({ page }) => {
  await inside(page, "avisos-muchos");
  await page.goto("/avisos");
  await expect(link(page, /^Manada/)).toHaveCount(50);
  await page.route("**/v1/family/notices?before=**", (route) => route.abort());
  await page.getByRole("button", { name: "Ver más" }).click();
  await expect(page.getByText("No han cargado los siguientes. Vuelve a intentarlo.")).toBeVisible();
  await expect(link(page, /^Manada/)).toHaveCount(50);
  await page.unroute("**/v1/family/notices?before=**");
  await page.getByRole("button", { name: "Ver más" }).dblclick();
  await expect(link(page, /^Manada/)).toHaveCount(60);
  await expect(page.getByRole("button", { name: "Ver más" })).toHaveCount(0);
});

test("confirming, once, and with what is on screen", async ({ page }) => {
  await inside(page, "avisos");
  const sent: unknown[] = [];
  page.on("request", (r) => r.url().endsWith("/confirm") && sent.push(r.postDataJSON()));
  await page.goto("/inicio");
  await link(page, /Acampada de otoño Nora y Mario · Falta confirmar/).click();
  await expect(title(page, "Acampada de otoño")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).dblclick();
  await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
  expect(sent).toEqual([{ version: 1 }]);
  expect(problemsWith("ReadingConfirmation", sent[0])).toEqual([]);
  await link(page, "Volver a Avisos").click();
  await expect(page.getByText("Confirma que lo has leído")).toHaveCount(0);
});

test("if it changes afterwards, it says so at the top and asks again", async ({ page }) => {
  await inside(page, "avisos-confirmado");
  await page.goto(camp);
  await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
  await group(page, { change: ANNOUNCEMENT, text: "Salimos a las 10:00." });
  await page.goto("/avisos");
  await expect(link(page, /Acampada de otoño.*Ha cambiado\. Confírmalo otra vez/)).toBeVisible();
  await link(page, /Acampada de otoño/).click();
  await expect(page.getByText("Ha cambiado desde que lo confirmaste")).toBeVisible();
  await expect(page.getByText("Tu confirmación anterior era de otro texto.")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).click();
  await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
  await expect(page.getByText("Ha cambiado desde que lo confirmaste")).toHaveCount(0);
});

test("if it changes while it is being read, nothing is confirmed and the new one is shown from the top", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto(camp);
  await expect(title(page, "Acampada de otoño")).toBeVisible();
  await group(page, { change: ANNOUNCEMENT, text: "Salimos a las 10:00." });
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).click();
  await expect(page.getByRole("paragraph").filter({ hasText: "El grupo lo acaba de cambiar" })).toBeFocused();
  await expect(page.getByText("Salimos a las 10:00.")).toBeVisible();
  expect((await seen(page)).confirmedAt).toBeUndefined();
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).click();
  await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
  expect((await seen(page)).version).toBe(2);
});

test("one that was withdrawn, or is not mine, is not there, and there is a way back", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto(camp);
  await expect(title(page, "Acampada de otoño")).toBeVisible();
  await group(page, { withdraw: ANNOUNCEMENT });
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).click();
  await expect(page.getByText("Este anuncio ya no está en el tablón.")).toBeVisible();
  await expect(page.getByText("Salimos el sábado")).toHaveCount(0);
  await page.goto(`/avisos/${NORA}`);
  await expect(page.getByText("Este aviso ya no está disponible.")).toBeVisible();
  await link(page, "Volver a Avisos").click();
  await expect(title(page, "Avisos")).toBeVisible();
});

test("without a connection it can be read and not confirmed; when it comes back, it can", async ({ page, context }) => {
  await inside(page, "avisos");
  await page.goto(camp);
  await expect(title(page, "Acampada de otoño")).toBeVisible();
  await expect.poll(async () => (await seen(page)).read).toBe(true);
  await context.setOffline(true);
  await expect(page.getByRole("button", { name: "Confirmar que lo he leído" })).toBeDisabled();
  await expect(page.getByText("Sin conexión. Puedes leerlo, pero para confirmar hace falta internet.")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).click();
  await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
});

test("what a person writes is painted as text, and leaves nothing in the browser", async ({ page, context }) => {
  const WORD = /zarzamora/i;
  const heard: string[] = [];
  const addresses: string[] = [];
  const dialogs: string[] = [];
  page.on("console", (m) => heard.push(m.text()));
  page.on("pageerror", (e) => heard.push(e.message));
  page.on("request", (r) => addresses.push(r.url(), JSON.stringify(r.headers())));
  page.on("framenavigated", (f) => addresses.push(f.url()));
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await inside(page, "avisos");
  const text = 'Zarzamora <img src="x" onerror="alert(1)"><script>alert(2)</script> <b>negrita</b>';
  await group(page, { change: ANNOUNCEMENT, text });
  await page.goto(camp);
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.locator("main img, main script, main b")).toHaveCount(0);
  expect(dialogs).toEqual([]);
  expect(await writtenDown(page)).not.toMatch(WORD);
  await page.getByRole("button", { name: "Confirmar que lo he leído" }).click();
  await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
  for (const place of ["/avisos", "/inicio", "/familia"]) {
    await page.goto(place);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await writtenDown(page)).not.toMatch(/zarzamora|patrullas|cartón|acampada/i);
  }
  await context.setOffline(true);
  await page.goto(camp).catch(() => undefined);
  expect(await page.locator("body").innerText()).not.toMatch(WORD);
  await context.setOffline(false);
  expect([...heard, ...addresses].join("\n")).not.toMatch(WORD);
});

test("the calendar file is made at the moment, and its name says nothing", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto(camp);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Añadir al calendario" }).click()]);
  expect(download.suggestedFilename()).toBe("evento.ics");
  const file = readFileSync(await download.path(), "utf8");
  expect(file).toContain("SUMMARY:Acampada de otoño\r\n");
  expect(file).toContain("DTSTART;VALUE=DATE:20261114\r\nDTEND;VALUE=DATE:20261115\r\n");
  await expect(page.getByText("Abre el archivo para guardarlo en tu calendario.")).toBeVisible();
  expect(await writtenDown(page)).not.toMatch(/DTSTART;VALUE=DATE:2026|SUMMARY:Acampada/i);
});

test("an attachment is asked for only when it is pressed, and opens apart", async ({ page }) => {
  await inside(page, "avisos");
  const links: string[] = [];
  page.on("request", (r) => r.url().endsWith("/link") && links.push(r.url()));
  await page.goto(camp);
  await expect(page.getByRole("button", { name: /Lista de material/ })).toBeVisible();
  expect(links).toEqual([]);
  const [tab] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: /Lista de material PDF · 240\sKB/ }).click()]);
  expect(await tab.evaluate(() => window.opener)).toBeNull();
  await expect.poll(() => links.length).toBe(1);
});

test("a holder has «Mi ficha», is spoken to, and sees only theirs", async ({ page }) => {
  await inside(page, "avisos-titular", SOFIA_PRIETO);
  await page.goto("/avisos");
  await expect(bar(page).getByRole("link", { name: "Mi ficha" })).toBeVisible();
  await expect(page.getByRole("radiogroup")).toHaveCount(0);
  await link(page, /^Clan Sin leer/).click();
  await expect(page.getByText("habla con tu kraal como siempre")).toBeVisible();
  // Somebody else's section, with its address.
  await page.goto(`/avisos/${CUBS_NOTICE}`);
  await expect(page.getByText("Este aviso ya no está disponible.")).toBeVisible();
});

test("the three places are always there, and everything the home shows leads to a screen", async ({ page }) => {
  await inside(page, "avisos");
  await page.goto("/inicio");
  await expect(bar(page).getByRole("link")).toHaveText(["Inicio", /Avisos/, "Familia"]);
  const places = await page.locator("main a[href], nav a[href]").evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
  expect(places.filter((p) => p.startsWith("/pronto"))).toEqual([]);
  for (const place of new Set(places)) {
    expect((await page.goto(place))!.status(), place).toBe(200);
    await expect(page.getByRole("heading").first()).toBeVisible();
  }
});
