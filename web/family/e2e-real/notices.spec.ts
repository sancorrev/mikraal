import { expect, test, type Page } from "@playwright/test";
import { newFamilyOf, newParents, pinAnnouncement, sendNotice, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal } from "./helpers";

// Package 11, 33: notices and the board against the real backend. The kraal web does not send them yet, so it is done
// through its API. Each test has its own families, looks only at what it wrote itself, and takes its announcement down.

const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const unread = async (page: Page) => Number(/(\d+) sin leer/.exec((await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: /^Avisos/ }).getAttribute("aria-label")) ?? "")?.[1] ?? 0);
const mark = () => Math.random().toString(36).slice(2, 8);
const TROOP = "2014-04-04";
const CUBS = "2017-04-04";

test("a notice of the section arrives, is read, and the number goes down", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: TROOP });
  const word = `zarzamora-${mark()}`;
  await sendNotice(`${word}: quedamos a las 10:00 en la puerta del local.\n\nTerminamos a las 13:00.`);
  await enter(page, family);
  await expect.poll(() => unread(page)).toBeGreaterThan(0);
  const before = await unread(page);
  await link(page, /^Avisos/).click();
  await expect(page.getByText(`Tienes ${before} sin leer.`)).toBeVisible();
  await page.getByRole("link").filter({ hasText: word }).click();
  await expect(title(page, "Tropa")).toBeVisible();
  await expect(page.getByText("Raúl Prieto Sanz · Hoy,", { exact: false })).toBeVisible();
  await link(page, "Volver a Avisos").click();
  await expect(page.getByRole("link").filter({ hasText: word })).toContainText("Leído");
  await expect.poll(() => unread(page)).toBe(before - 1);
  await nothingPersonal(page, family, word);
});

test("an announcement is confirmed, changes, and is asked again", async ({ page }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: TROOP });
  const name = `Salida ${mark()}`;
  const announcement = await pinAnnouncement(name, "Salimos a las 9:00.");
  const confirm = page.getByRole("button", { name: "Confirmar que lo he leído" });
  try {
    await enter(page, family);
    await page.goto(`/avisos/tablon/${announcement.id}`);
    await expect(title(page, name)).toBeVisible();
    await confirm.click();
    await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();

    await announcement.change("Salimos a las 10:00.");
    await link(page, "Volver a Avisos").click();
    await expect(link(page, new RegExp(name))).toContainText("Ha cambiado. Confírmalo otra vez");
    await link(page, new RegExp(name)).click();
    await expect(page.getByText("Ha cambiado desde que lo confirmaste")).toBeVisible();
    await expect(page.getByText("Salimos a las 10:00.")).toBeVisible();

    // And once more, while it is on screen: what is confirmed is never something they have not read.
    await announcement.change("Salimos a las 11:00.");
    await confirm.click();
    await expect(page.getByText("El grupo lo acaba de cambiar")).toBeVisible();
    await expect(page.getByText("Salimos a las 11:00.")).toBeVisible();
    await confirm.click();
    await expect(page.getByText("Has confirmado que lo has leído")).toBeVisible();
    await nothingPersonal(page, family, name);
  } finally {
    await announcement.takeDown();
  }
  await page.reload();
  await expect(page.getByText("Este anuncio ya no está en el tablón.")).toBeVisible();
});

test("a family of another section or another group does not see it, not even with its address", async ({ browser }) => {
  const [cubs, [drago]] = await Promise.all([newFamilyOf({ name: "Mario", birthDate: CUBS }), newParents("Drago 77", ["Noa"])]);
  const word = `zarzamora-${mark()}`;
  const notice = await sendNotice(`${word}: solo para la tropa.`);
  const announcement = await pinAnnouncement(`Salida ${word}`, "Solo para la tropa.");
  const looks = async (family: Family) => {
    const context = await browser.newContext({ locale: "es-ES", viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await enter(page, family);
    await page.goto("/avisos");
    await expect(title(page, "Avisos")).toBeVisible();
    await expect(page.getByText(word)).toHaveCount(0);
    await page.goto(`/avisos/${notice}`);
    await expect(page.getByText("Este aviso ya no está disponible.")).toBeVisible();
    await page.goto(`/avisos/tablon/${announcement.id}`);
    await expect(page.getByText("Este anuncio ya no está en el tablón.")).toBeVisible();
    await expect(page.getByText(word)).toHaveCount(0);
    await context.close();
  };
  try {
    await looks(cubs);
    await looks(drago);
  } finally {
    await announcement.takeDown();
  }
});

test("«Cómo te avisamos» is kept in the account, and nothing offers a push this installation cannot send", async ({ page, browser }) => {
  const family = await newFamilyOf({ name: "Nora", birthDate: TROOP });
  await enter(page, family);
  await link(page, /^Avisos/).click();
  await link(page, /Cómo te avisamos/).click();
  await expect(page.getByRole("heading", { name: "Por ahora avisamos por correo" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Activar/ })).toHaveCount(0);
  const email = page.getByRole("checkbox", { name: "Recordatorios: Correo" });
  await expect(email).toBeChecked();
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/notification-preferences"));
  await email.click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByText("De «Recordatorios» no te llegará nada")).toBeVisible();
  // What cannot be silenced keeps one channel, before even asking.
  await page.getByRole("checkbox", { name: "Lo que te piden: Móvil" }).click();
  await expect(page.getByRole("checkbox", { name: "Lo que te piden: Móvil" })).not.toBeChecked();
  await page.getByRole("checkbox", { name: "Lo que te piden: Correo" }).click();
  await expect(page.getByText("Aquí tiene que quedar uno.")).toBeVisible();

  // Another phone of the same person.
  const later = await browser.newContext({ locale: "es-ES", viewport: { width: 390, height: 844 } });
  const other = await later.newPage();
  await enter(other, family);
  await other.goto("/avisos/como-te-avisamos");
  await expect(other.getByRole("checkbox", { name: "Recordatorios: Correo" })).not.toBeChecked();
  await expect(other.getByRole("checkbox", { name: "Lo que te piden: Móvil" })).not.toBeChecked();
  await expect(other.getByRole("checkbox", { name: "Lo que te piden: Correo" })).toBeChecked();
  await later.close();
});
