import { expect, test, type Page } from "@playwright/test";
import { signupSeenBy, signUpFor, waitFor } from "../../e2e-support/family";
import { newFamily, publishOuting } from "../../e2e-support/group";
import { keptInBrowser, MARTA, NOTHING_KEPT, openAs, PABLO } from "./helpers";

// Package 12, from the kraal web and against the real backend. Each test has its own families and cancels its outing.

const RAUL = "raul.prieto@example.com";
const main = (page: Page) => page.locator("main");
const button = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: true });
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const confirm = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true }).dblclick();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const mark = () => Math.random().toString(36).slice(2, 8);

async function mailsTo(email: string, words: string) {
  const answer = await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${email}" ${words}`)}`);
  return ((await answer.json()) as { messages: unknown[] }).messages.length;
}

test("from a draft to cancelled: published, full, a place offered, moved and signed again", async ({ page }) => {
  test.setTimeout(150_000);
  const [first, second] = [await newFamily("Leo"), await newFamily("Nora")];
  const [leo, nora] = [`Leo ${first.surnames}`, `Nora ${second.surnames}`];
  const name = `Ruta ${mark()}`;

  await openAs(page, MARTA, "/actividades");
  await main(page).or(page.locator("header")).getByRole("link", { name: "Nueva actividad" }).click();
  await page.getByRole("checkbox", { name: "Tropa" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByLabel("Empieza", { exact: true }).fill(inDays(30));
  await page.getByLabel("Hora de inicio").fill("09:00");
  await page.getByLabel("Lugar", { exact: true }).fill("Molinos de Peña Alta");
  await page.getByLabel("Plazas", { exact: true }).fill("1");
  await main(page).getByText("La ofrece la coordinación", { exact: true }).click();
  await button(page, "Guardar borrador").click();
  await expect(page.getByText("Borrador guardado. Solo lo ve quien puede publicarlo.")).toBeVisible();
  await expect(page).toHaveURL(/[0-9a-f-]{36}\/editar$/);
  const id = page.url().split("/").at(-2)!;
  await expect(signupSeenBy(first, id)).rejects.toThrow();
  await main(page).getByText("La autorización", { exact: true }).click();
  await expect(main(page)).toContainText(new RegExp(`BORRADOR[\\s\\S]*${name}[\\s\\S]*Molinos de Peña Alta`));
  await button(page, "Publicar").click();
  await confirm(page, "Publicar");
  await expect(page).toHaveURL(new RegExp(`${id}$`));
  await expect(page.getByText("Todavía no hay nadie")).toBeVisible();

  await signUpFor(first, first.children[0]!, id);
  await waitFor(second, second.children[0]!, id);
  await page.reload();
  await expect(row(page, leo)).toContainText("Firmada");
  const line = page.getByRole("region", { name: "Lista de espera" });
  await expect(line).toContainText(nora);
  await expect(line).toContainText("Ahora no hay ninguna plaza libre.");

  await button(page, "Cambiar plazas").click();
  await page.getByRole("dialog").getByLabel("Plazas").fill("2");
  await confirm(page, "Guardar plazas");
  await expect(page.getByText("Ahora hay 2 plazas.")).toBeVisible();
  await line.getByRole("button", { name: `Ofrecer plaza a ${nora}` }).click();
  await confirm(page, "Ofrecer plaza");
  await expect(line).toContainText("Ofrecida hasta el");
  expect((await signupSeenBy(second, id)).members[0]?.signup?.status).toBe("place-offered");

  await main(page).getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Lugar", { exact: true }).fill("Refugio de La Calzada");
  await expect(page.getByText(/la firma que ya tienes deja de valer/)).toBeVisible();
  await button(page, "Guardar y pedir las firmas").click();
  await expect(row(page, leo)).toContainText("Falta firmar otra vez");
  expect((await signupSeenBy(first, id)).members[0]?.signup).toMatchObject({ status: "accepted", authorization: "to-sign-again" });

  await button(page, "Cancelar la actividad").click();
  await confirm(page, "Cancelar la actividad");
  await expect(page.getByText("Actividad cancelada. Hemos avisado a las familias.")).toBeVisible();
  expect((await signupSeenBy(first, id)).status).toBe("cancelled");
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("a scouter signs somebody up, the coordination reminds the family, and the secretary sees nothing of health", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const family = await newFamily("Hugo");
  const hugo = `Hugo ${family.surnames}`;
  const name = `Ruta ${mark()}`;
  const outing = await publishOuting(name, { places: 5 });
  try {
    await openAs(page, RAUL, `/actividades/${outing.id}`);
    await page.getByRole("button", { name: "Inscribir" }).click();
    await page.getByRole("dialog").getByRole("combobox").selectOption({ label: hugo });
    await confirm(page, "Inscribir");
    await expect(page.getByText(`${hugo} tiene la plaza guardada. Falta la firma de su familia.`)).toBeVisible();
    await expect(row(page, hugo)).toHaveCount(1);
    await expect(button(page, "Cancelar la actividad")).toHaveCount(0);
    expect((await signupSeenBy(family, outing.id)).members[0]?.signup).toMatchObject({ status: "authorization-pending", authorization: "to-sign" });

    const marta = await browser.newPage();
    await openAs(marta, MARTA, `/actividades/${outing.id}`);
    await expect(marta.getByRole("region", { name: "Fichas de salud" })).toContainText(hugo);
    await button(marta, "Recordar a 1 familia").click();
    await expect(marta.getByText(/^Hemos recordado a 1 familia/)).toBeVisible();
    await expect(button(marta, /^Recordar/)).toHaveCount(0);
    await expect.poll(() => mailsTo(family.email, "subject:\"Falta tu firma\""), { timeout: 20_000 }).toBe(1);
    // A mail never says which activity it is, nor who goes.
    expect(await mailsTo(family.email, `"${name}"`)).toBe(0);
    await marta.close();

    const pablo = await browser.newPage();
    await openAs(pablo, PABLO, `/actividades/${outing.id}`);
    await expect(row(pablo, hugo)).toContainText("Falta la firma");
    await expect(pablo.getByText("Fichas de salud")).toHaveCount(0);
    await pablo.close();
  } finally {
    await outing.cancel();
  }
});
