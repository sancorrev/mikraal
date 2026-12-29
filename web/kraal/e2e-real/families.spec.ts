import { expect, test, type Page } from "@playwright/test";
import { acceptInvitation, askToBeLinked, newMother, uninvitedMother } from "../../e2e-support/group";
import { addressesOf, IRENE, keptInBrowser, MARTA, NOTHING_KEPT, openAs, PABLO } from "./helpers";

// Package 03 from the secretary's side: inviting, correcting the address, cancelling, and whoever asks to be linked.

const dialog = (page: Page) => page.getByRole("dialog");

/** Writes the address, says it has been checked and sends it: the id is what the link of the email carries. */
async function sendTo(page: Page, email: string): Promise<string> {
  await dialog(page).getByRole("textbox").fill(email);
  await dialog(page).getByRole("checkbox").click();
  const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/invitations"));
  await dialog(page).getByRole("button", { name: "Enviar invitación" }).click();
  const { invitations } = (await (await answer).json()) as { invitations: { id: string }[] };
  return invitations[0]!.id;
}

test("invited, sent again to another address, and only the second one lets her in", async ({ page }) => {
  test.setTimeout(90_000);
  const [wrong, right] = [await newMother(), await newMother()];
  const { member, surnames } = await uninvitedMother("Brezo 214", "Nerea");
  const addresses = addressesOf(page);
  await openAs(page, PABLO, "/familias");
  await page.getByLabel(/Buscar por nombre/).fill(surnames);
  await expect(page.getByRole("row").filter({ hasText: `Nerea ${surnames}` })).toContainText("Sin invitar");
  await page.getByRole("link", { name: `Abrir Madre ${surnames}` }).click();
  await expect(page).toHaveURL(new RegExp(`/censo/${member}$`));

  await page.getByRole("button", { name: `Invitar a Madre ${surnames}` }).click();
  const first = await sendTo(page, wrong.email);
  await expect(page.getByText(`Invitación enviada a Madre ${surnames}.`)).toBeVisible();
  await page.getByRole("button", { name: `Reenviar la invitación de Madre ${surnames}` }).click();
  await expect(dialog(page).getByRole("textbox")).toHaveValue(wrong.email);
  const second = await sendTo(page, right.email);
  await expect(page.getByText(new RegExp(`Enviada a ${right.email}`))).toBeVisible();

  await expect(acceptInvitation(wrong, first)).rejects.toThrow(/invitation-cancelled/);
  await expect(acceptInvitation(wrong, second)).rejects.toThrow(/invitation-for-another-email/);
  await acceptInvitation(right, second);
  await page.reload();
  await expect(page.getByRole("region", { name: "Tutores" })).toContainText("Con cuenta");
  await expect(page.getByRole("button", { name: /Reenviar|Anular/ })).toHaveCount(0);

  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
  const local = addresses.filter((url) => url.startsWith("http://localhost:3001"));
  for (const url of local) expect(decodeURIComponent(url)).not.toMatch(new RegExp(`${surnames}|${right.email}|${wrong.email}`));
});

test("several at once, and cancelled together: none of the links opens", async ({ page }) => {
  test.setTimeout(90_000);
  const accounts = [await newMother(), await newMother()] as const;
  const people = [await uninvitedMother("Brezo 214", "Aitana"), await uninvitedMother("Brezo 214", "Berta")] as const;
  await openAs(page, PABLO, "/familias");
  const choose = async () => {
    for (const { surnames } of people) await page.getByRole("checkbox", { name: new RegExp(surnames) }).click();
  };
  await choose();
  await page.getByRole("button", { name: "Invitar", exact: true }).click();
  for (const [at, { surnames }] of people.entries()) await dialog(page).getByLabel(`Correo de Madre ${surnames}`).fill(accounts[at]!.email);
  await dialog(page).getByRole("checkbox").click();
  const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/invitations"));
  await dialog(page).getByRole("button", { name: "Enviar 2 invitaciones" }).dblclick();
  const { invitations } = (await (await answer).json()) as { invitations: { id: string; email: string }[] };
  await expect(page.getByText("2 invitaciones enviadas.")).toBeVisible();

  await choose();
  await page.getByRole("button", { name: "Anular invitaciones" }).click();
  for (const { email } of accounts) await expect(dialog(page)).toContainText(email);
  await dialog(page).getByRole("button", { name: "Anular 2 invitaciones" }).click();
  await expect(page.getByText("2 invitaciones anuladas.")).toBeVisible();
  for (const account of accounts) {
    const { id } = invitations.find(({ email }) => email === account.email)!;
    await expect(acceptInvitation(account, id)).rejects.toThrow(/invitation-cancelled/);
  }
});

test("whoever says to be in the group is shown with whom they match; inviting is a separate decision", async ({ page }) => {
  test.setTimeout(90_000);
  const [mother, stranger] = [await newMother(), await newMother()];
  const { child, surnames, birthDate } = await uninvitedMother("Brezo 214", "Greta");
  await askToBeLinked(mother, { name: child, surnames, birthDate });
  await askToBeLinked(stranger, { name: "Nadie", surnames: stranger.surnames, birthDate });
  await openAs(page, PABLO, "/solicitudes/vinculos");
  const list = page.getByRole("navigation", { name: "Peticiones de vínculo por responder" });
  await list.getByRole("button", { name: new RegExp(`${child} ${surnames}`) }).click();
  await expect(page.getByText(`${child} ${surnames} · Tropa`)).toBeVisible();
  await page.getByRole("button", { name: `Invitar a Madre ${surnames}` }).click();
  const id = await sendTo(page, mother.email);
  await expect(page.getByText(`Invitación enviada a Madre ${surnames}.`)).toBeVisible();
  await acceptInvitation(mother, id);
  await page.getByRole("button", { name: "Dar por atendida" }).click();
  await dialog(page).getByRole("button", { name: "Dar por atendida" }).click();
  await expect(page.getByText(`Petición de ${child} ${surnames} atendida.`)).toBeVisible();
  await expect(list.getByText(`${child} ${surnames}`)).toHaveCount(0);

  await list.getByRole("button", { name: new RegExp(`Nadie ${stranger.surnames}`) }).click();
  await expect(page.getByText(/Nadie del censo tiene ese nombre/)).toBeVisible();
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Descartar petición" }).click();
  await expect(page.getByText(`Petición de Nadie ${stranger.surnames} atendida.`)).toBeVisible();
});

test("a section's coordination has neither families nor requests, not even with the address, nor the addresses of anybody", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const mother = await newMother();
  const { member, surnames } = await uninvitedMother("Brezo 214", "Irati");
  const other = await browser.newPage();
  await openAs(other, MARTA, `/censo/${member}`);
  await other.getByRole("button", { name: `Invitar a Madre ${surnames}` }).click();
  await sendTo(other, mother.email);
  await expect(other.getByText(`Invitación enviada a Madre ${surnames}.`)).toBeVisible();
  await other.close();

  await openAs(page, IRENE, `/censo/${member}`);
  await expect(page.getByRole("region", { name: "Tutores" })).toContainText("Invitación enviada");
  await expect(page.getByText(mother.email)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Familias" })).toHaveCount(0);
  await page.goto("/familias");
  await expect(page.locator("main")).toContainText("Tu cargo no permite hacer esto");
  await page.goto("/solicitudes/vinculos");
  await expect(page.locator("main")).toContainText("Tu cargo no permite hacer esto");
});
