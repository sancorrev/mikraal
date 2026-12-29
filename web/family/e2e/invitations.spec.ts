import { expect, test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import {
  call, CANCELLED, EXPIRED, HOLDER_INVITATION, INVITATION, invitationPlace, inside, OTHER_EMAIL, OTHER_GROUP_INVITATION, SOFIA_PRIETO, TOO_YOUNG, USED,
} from "./inside-helpers";

// Package 03 · 22: the invitation of a group, from its link and from the home.

const answers = (page: Page) => {
  const sent: string[] = [];
  page.on("request", (r) => /invitations\/(accept|reject)$/.test(r.url()) && sent.push(r.url().split("/").pop()!));
  return sent;
};

test("from the home: joining opens the group, with the children it was for, and a double press sends one", async ({ page }) => {
  await inside(page, "invitacion", SERGIO);
  const sent = answers(page);
  await page.goto("/inicio");
  await page.getByRole("link", { name: "Ver la invitación" }).click();
  await expect(page.getByText("Nora Vidal Molina")).toBeVisible();
  // Looking at it answers nothing.
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Unirme a Brezo 214" }).dblclick();
  await page.waitForURL("**/inicio");
  await expect(page.getByText(/Tienes \d+ cosas? por hacer/)).toBeVisible();
  expect(sent).toEqual(["accept"]);
  await page.goto("/familia");
  await expect(page.getByRole("link", { name: /Nora/ })).toBeVisible();
});

test("«No son mis hijos» asks first, tells the group and joins nobody", async ({ page }) => {
  await inside(page, "invitacion", SERGIO);
  const sent = answers(page);
  await page.goto(invitationPlace(INVITATION));
  await page.getByRole("link", { name: "No son mis hijos" }).click();
  await expect(page.getByText("Esta invitación dejará de valer.")).toBeVisible();
  await page.getByRole("link", { name: "Volver a la invitación" }).click();
  await page.getByRole("link", { name: "No son mis hijos" }).click();
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Avisar a la secretaría" }).dblclick();
  await expect(page.getByRole("heading", { name: "Gracias por avisar" })).toBeFocused();
  expect(sent).toEqual(["reject"]);
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page.getByText("Aún no estás en ningún grupo")).toBeVisible();
  await page.goto(invitationPlace(INVITATION));
  await expect(page.getByRole("heading", { name: "Esta invitación ya se usó" })).toBeVisible();
});

for (const [why, id, title] of [
  ["expired", EXPIRED, "Esta invitación ha caducado"],
  ["used", USED, "Esta invitación ya se usó"],
  ["cancelled", CANCELLED, "El grupo ha anulado esta invitación"],
  ["for another email", OTHER_EMAIL, "Esta invitación es para otro correo"],
  ["that does not exist", "01900000-0000-7000-8000-000000000001", "No hay ninguna invitación"],
] as const) {
  test(`one ${why} says so, and not whose it is nor which group's`, async ({ page }) => {
    await inside(page, "sin-grupo");
    await page.goto(invitationPlace(id));
    await expect(page.getByRole("heading", { name: title })).toBeFocused();
    await expect(page.locator("main")).not.toContainText(/Nora|Mario|Brezo/);
    await expect(page.getByRole("button", { name: /Unirme/ })).toHaveCount(0);
    await page.goto(`${invitationPlace(id)}/rechazar`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  });
}

test("a holder joins and then sees who can act for them", async ({ page }) => {
  await inside(page, "invitacion-titular", SOFIA_PRIETO);
  await page.goto(invitationPlace(HOLDER_INVITATION));
  await expect(page.getByText("Podrás llevar tu propia ficha")).toBeVisible();
  await expect(page.getByRole("link", { name: "No soy yo" })).toBeVisible();
  await page.getByRole("button", { name: "Unirme a Brezo 214" }).click();
  await expect(page.getByRole("link", { name: "Revisar y confirmar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mi ficha" })).toHaveAttribute("aria-current", /page|true/);
});

test("somebody under 18 cannot accept it yet, and it still waits for them", async ({ page }) => {
  await inside(page, "invitacion-titular", SOFIA_PRIETO);
  await page.goto(invitationPlace(TOO_YOUNG));
  await page.getByRole("button", { name: "Unirme a Brezo Alto 61" }).click();
  await expect(page.getByRole("heading", { name: "Podrás aceptarla cuando cumplas 18" })).toBeVisible();
  const { invitations } = await call<{ invitations: { id: string }[] }>(page, "GET", "/v1/invitations");
  expect(invitations.map((i) => i.id)).toContain(TOO_YOUNG);
});

test("an answer that never came: trying again finds it was already accepted", async ({ page }) => {
  await inside(page, "invitacion", SERGIO);
  await page.goto(invitationPlace(INVITATION));
  let lost = false;
  await page.route("**/invitations/accept", async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Unirme a Brezo 214" }).click();
  await page.getByRole("button", { name: "Unirme a Brezo 214" }).click();
  await page.waitForURL("**/inicio");
  await expect(page.getByText(/Tienes \d+ cosas? por hacer/)).toBeVisible();
});

test("without any: looking again finds the one that arrived meanwhile", async ({ page }) => {
  await inside(page, "sin-grupo");
  await page.goto("/invitaciones");
  await expect(page.getByRole("link", { name: "Buscar mi grupo" })).toHaveAttribute("href", "/buscar-grupo");
  await call(page, "POST", "/v1/dev/family", { family: "invitacion" });
  await page.getByRole("button", { name: "Volver a mirar" }).click();
  await page.waitForURL(`**${invitationPlace(INVITATION)}`);
  await expect(page.getByRole("heading", { name: "Brezo 214" })).toBeVisible();
});

test("whoever already has a group finds the invitation of another in Familia, and joining opens it", async ({ page }) => {
  await inside(page, "invitacion-otro-grupo");
  await page.goto("/familia");
  await page.getByRole("link", { name: /Brezo Alto 61 Para unirte como familia de Leo/ }).click();
  await page.waitForURL(`**${invitationPlace(OTHER_GROUP_INVITATION)}`);
  await page.getByRole("button", { name: "Unirme a Brezo Alto 61" }).click();
  await page.waitForURL("**/inicio");
  await page.getByRole("link", { name: "Familia" }).click();
  await expect(page.getByRole("link", { name: /Brezo Alto 61 Cambiar/ })).toBeVisible();
  await expect(page.getByText("Leo")).toBeVisible();
  await expect(page.getByText("Nora")).toHaveCount(0);
});

test("if the invitations did not load in Familia, it says so", async ({ page }) => {
  await inside(page, "familia");
  await page.route("**/fake/v1/invitations", (route) => route.fulfill({ status: 500, json: { code: "internal" }, contentType: "application/problem+json" }));
  await page.goto("/familia");
  await expect(page.getByText("No han cargado tus invitaciones")).toBeVisible();
  await expect(page.getByRole("link", { name: /Nora/ })).toBeVisible();
});

test("without a session, a link asks to come in first, and comes back to the invitation", async ({ page }) => {
  await page.goto(invitationPlace(INVITATION));
  await page.waitForURL(/\/entrar\?/);
  expect(new URL(page.url()).searchParams.get("volver")).toBe(invitationPlace(INVITATION));
});
