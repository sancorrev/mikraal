import { expect, test, type Page } from "@playwright/test";
import { askToLeave, newFamily, rightsRequestsOf } from "../../e2e-support/group";
import { IRENE, keptInBrowser, NOTHING_KEPT, openAs, PABLO } from "./helpers";

// Package 14 from the secretary's side, against the real backend: what the family asked, handled, rejected or not asked.

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const inDays = (count: number) => new Date(Date.now() + count * 86_400_000).toISOString().slice(0, 10);

test("a mother asks to leave and have the data deleted: it is handled with a last day, and she sees it", async ({ page }) => {
  const family = await newFamily("Nora");
  const [nora] = family.children;
  const id = await askToLeave(family, nora!, "erasure");
  await openAs(page, PABLO, "/solicitudes/bajas");
  await page.getByRole("button", { name: new RegExp(`Nora ${family.surnames}`) }).click();
  await expect(page).toHaveURL(new RegExp(`/solicitudes/bajas/${id}$`));
  await expect(page.getByRole("heading", { name: `Baja y borrado de datos de Nora ${family.surnames}` })).toBeVisible();
  await page.getByRole("link", { name: "Tramitar la baja" }).click();
  await expect(page.getByText(/^\d+ personas? de Tropa/)).toBeVisible();
  await expect(page.getByText("Se borran")).toBeVisible();
  const lastDay = inDays(5);
  await page.getByLabel("Último día en el grupo").fill(lastDay);
  await button(page, "Dar de baja y borrar los datos").click();
  await button(page, "Dar de baja y borrar").click();
  await expect(page.getByText(/^Baja tramitada/)).toBeVisible();
  expect((await rightsRequestsOf(family)).requests[0]).toMatchObject({ id, status: "accepted", lastDay });
  await page.goto(`/solicitudes/bajas/${id}`);
  await expect(page.getByText(/^Los datos se empiezan a borrar el /)).toBeVisible();
  expect(await keptInBrowser(page)).toEqual(NOTHING_KEPT);
});

test("rejected with a reason, and then withdrawn from the record without being asked", async ({ page }) => {
  const family = await newFamily("Mario");
  const [mario] = family.children;
  const id = await askToLeave(family, mario!, "withdrawal");
  await openAs(page, PABLO, `/solicitudes/bajas/${id}`);
  await button(page, "Rechazar").click();
  await page.getByRole("dialog").getByRole("textbox").fill("Lo hemos hablado: sigue hasta junio.");
  await button(page, "Rechazar petición").click();
  await expect(page.getByText("Petición rechazada. La familia lo lee en la app.")).toBeVisible();
  expect((await rightsRequestsOf(family)).requests[0]).toMatchObject({ id, status: "rejected", reason: "Lo hemos hablado: sigue hasta junio." });

  await page.goto(`/censo/${mario!.id}`);
  await page.getByRole("link", { name: "Dar de baja" }).click();
  await expect(page.getByText("Sin petición de la familia")).toBeVisible();
  await page.getByLabel("Último día en el grupo").fill(inDays(3));
  await button(page, "Dar de baja a Mario").click();
  await button(page, "Dar de baja").click();
  await expect(page.getByText(/^Baja tramitada/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Ya tiene la baja tramitada/)).toBeVisible();
});

test("whoever coordinates only a section is not offered it, nor can open it", async ({ page }) => {
  const family = await newFamily("Vera");
  const [vera] = family.children;
  await openAs(page, IRENE, `/censo/${vera!.id}`);
  await expect(page.getByRole("heading", { level: 1, name: `Vera ${family.surnames}` })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dar de baja" })).toHaveCount(0);
  const answer = page.waitForResponse((r) => r.url().includes("withdrawal-summary"));
  await page.goto(`/censo/${vera!.id}/baja`);
  expect((await answer).status()).toBe(403);
  await expect(button(page, "Dar de baja a Vera")).toHaveCount(0);
});
