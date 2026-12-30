import { expect, test, type Page } from "@playwright/test";
import { newFamilyOf, newParents, publishOuting, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal } from "./helpers";

// Package 12, 35 to 38, against the real backend. The kraal web does not publish activities yet, so it is done through
// its API. Each test has its own families and its own outing, and cancels it.

const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const person = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true });
const mark = () => Math.random().toString(36).slice(2, 8);
const TROOP = "2014-04-04";

interface Seen {
  members: { id: string; signup?: { id: string; status: string; authorization?: string } }[];
}
const signupsOf = async (family: Family, activity: string) => (await family.ask<Seen>(`/v1/family/activities/${activity}`)).members.map((m) => m.signup);

test("two siblings are signed up with one signature, and what changes is signed again", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: TROOP }, { name: "Mario", birthDate: TROOP });
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name, { places: 10, priceCents: 600 });
  try {
    await enter(page, family);
    await link(page, "Ver el calendario").click();
    await link(page, new RegExp(name)).click();
    await expect(title(page, name)).toBeVisible();
    await link(page, "Inscribir").click();
    await expect(page.getByText("BORRADOR · Texto de muestra, no es un texto legal.")).toBeVisible();
    await person(page, "Nora").click();
    await person(page, "Mario").click();
    await expect(page.getByText("12 €")).toBeVisible();
    await button(page, "Firmar por Mario y Nora").or(button(page, "Firmar por Nora y Mario")).dblclick();
    await expect(title(page, "Ya tienen plaza")).toBeVisible();
    expect((await signupsOf(family, outing.id)).map((s) => [s?.status, s?.authorization])).toEqual(Array(2).fill(["accepted", "signed"]));

    await outing.movedTo("Refugio de La Calzada");
    await page.goto("/inicio");
    // What has to be paid for it is there too.
    await link(page, new RegExp(name)).filter({ hasText: /firm/i }).first().click();
    await expect(title(page, "Ha cambiado. Firma otra vez")).toBeVisible();
    await expect(page.getByText("Lugar: Refugio de La Calzada")).toBeVisible();
    await button(page, /^Firmar por/).click();
    await expect(title(page, "Firmado otra vez")).toBeVisible();
    expect((await signupsOf(family, outing.id)).map((s) => [s?.status, s?.authorization])).toEqual(Array(2).fill(["accepted", "signed"]));
    await nothingPersonal(page, family, name, "Calzada");
  } finally {
    await outing.cancel();
  }
});

test("full, one waits, a place is offered, and it is accepted", async ({ page }) => {
  const [first, second] = [await newFamilyOf({ name: "Leo", birthDate: TROOP }), await newFamilyOf({ name: "Nora", birthDate: TROOP })];
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name, { places: 1 });
  try {
    await outing.signUpOnTheSpot(first.children[0]!.id);
    await enter(page, second);
    await page.goto(`/calendario/${outing.id}`);
    await expect(page.getByRole("heading", { name: "No quedan plazas" })).toBeVisible();
    await button(page, "Apuntar a la lista de espera").click();
    await expect(title(page, "En lista de espera")).toBeVisible();

    // The other family says no, and the coordination chooses who gets the place.
    const other = await page.context().browser()!.newContext({ baseURL: "http://localhost:3000", locale: "es-ES", viewport: { width: 390, height: 844 } });
    const theirs = await other.newPage();
    await enter(theirs, first);
    await theirs.goto(`/calendario/${outing.id}/firmar`);
    await expect(title(theirs, "Falta tu firma para Leo")).toBeVisible();
    await link(theirs, "Leo no va").click();
    await button(theirs, "Decir que no va").click();
    await expect(title(theirs, name)).toBeVisible();
    await other.close();

    const [waiting] = await signupsOf(second, outing.id);
    expect(waiting?.status).toBe("waiting");
    await outing.offerPlaceTo(waiting!.id);
    await page.goto("/inicio");
    await link(page, /Ver la plaza/).click();
    await expect(title(page, "Hay una plaza para Nora")).toBeVisible();
    await button(page, "Firmar y aceptar la plaza").click();
    await expect(title(page, "Ya tiene plaza")).toBeVisible();
    expect((await signupsOf(second, outing.id))[0]).toMatchObject({ status: "accepted", authorization: "signed" });
  } finally {
    await outing.cancel();
  }
});

test("a guardian without the right to sign sees it, and who can", async ({ page }) => {
  const [mother, father] = await newParents("Brezo 214", ["Nora"], ["view", "notices"]);
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name);
  try {
    await enter(page, father, "Padre");
    await page.goto(`/calendario/${outing.id}`);
    await expect(title(page, name)).toBeVisible();
    const [nora] = (await father.ask<{ members: { called: boolean; canSignUp: boolean; whoCanSign: string[] }[] }>(`/v1/family/activities/${outing.id}`)).members;
    expect(nora).toMatchObject({ called: true, canSignUp: false, whoCanSign: [`Madre ${mother.surnames}`] });
    await expect(page.getByText(`Puede hacerlo Madre ${mother.surnames}.`)).toBeVisible();
    await expect(link(page, /Inscribir/)).toHaveCount(0);
  } finally {
    await outing.cancel();
  }
});

test("the link gives the calendar to whoever has it, until it is revoked", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: TROOP });
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name);
  try {
    await enter(page, family);
    await page.goto("/calendario/enlace");
    await button(page, "Crear mi enlace").click();
    await expect(title(page, "Tu enlace")).toBeVisible();
    const address = (await page.getByText(/\.ics$/).textContent())!;
    const read = () => fetch(address);
    const file = await (await read()).text();
    expect(file).toContain("BEGIN:VCALENDAR");
    expect(file.replaceAll(/\r?\n /g, "")).toContain(name);
    expect(file).not.toContain("Nora");
    await nothingPersonal(page, family, address.split("/").at(-1)!);
    await page.reload();
    await button(page, "Anular el enlace").click();
    await expect(page.getByText("Enlace anulado. Ya no funciona en ningún calendario.")).toBeVisible();
    expect((await read()).status).toBe(404);
  } finally {
    await outing.cancel();
  }
});
