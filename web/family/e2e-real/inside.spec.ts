import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { approveRequest, changeRights, newFamily, overview, rejectRequest, type Family } from "../../e2e-support/group";
import { readableStorage, resetClock, signInAtProvider } from "./helpers";

// Packages 03, 05, 06 and 09: inside the app, against the real backend, the real file store and the real provider.

const SAMPLES = join(__dirname, "../../../bruno/samples");
const card = { name: "tarjeta-de-la-nina.jpg", mimeType: "image/jpeg", buffer: readFileSync(join(SAMPLES, "health-card-photo.jpg")) };

async function enter(page: Page, family: Family) {
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Entrar" }).click();
  await signInAtProvider(page, family.email);
  await expect(page.getByRole("heading", { name: "Hola, Madre" })).toBeVisible();
}

async function nothingPersonal(page: Page, family: Family) {
  const kept = await readableStorage(page);
  const personal = [family.email, family.surnames, ...family.children.map((c) => c.name)];
  for (const p of personal) {
    expect(kept.plain).not.toContain(p);
    expect(kept.cachedText).not.toContain(p);
    expect(page.url()).not.toContain(encodeURIComponent(p));
  }
  expect(kept.cached.every((p) => p === "/" || p === "/manifest.webmanifest" || /^\/(_next\/static|brand|icons)\//.test(p))).toBe(true);
  expect(Object.values(kept.databases).flat()).toEqual([]);
}

async function healthCard(family: Family) {
  const child = family.children[0]!;
  const found = (await overview(family, child)).documents.find((d) => d.type.name === "Tarjeta sanitaria");
  return { ...found!, place: `/familia/${child.id}/documentos/${found!.type.id}` };
}

async function sendCard(page: Page, pages: number) {
  await page.getByTestId("files").setInputFiles(Array.from({ length: pages }, () => card));
  await expect(page.getByRole("button", { name: `Quitar la página ${pages}` })).toBeVisible();
  await page.getByLabel("Caduca el").fill(`${new Date().getFullYear() + 3}-06-30`);
  await page.getByRole("button", { name: "Enviar documento" }).dblclick();
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible({ timeout: 20_000 });
}

test.beforeAll(() => resetClock());

test("a document: delivered to the real store, in review, rejected with its reason, sent again and approved", async ({ page, context }) => {
  const family = await newFamily("Aitana");
  const [child] = family.children;
  const stored: { url: string; status: number }[] = [];
  page.on("response", (r) => r.request().method() === "PUT" && r.url().includes(":9000") && stored.push({ url: r.url(), status: r.status() }));
  await enter(page, family);
  await expect(page.getByRole("link", { name: /Tarjeta sanitaria/ }).or(page.getByRole("heading", { name: "Tarjeta sanitaria" })).first()).toBeVisible();

  const { place } = await healthCard(family);
  await page.goto(`${place}/entregar`);
  await sendCard(page, 2);
  expect(stored.map((s) => s.status)).toEqual([200, 200]);
  await nothingPersonal(page, family);

  // Opening it: only when pressed, in another tab, from the backend.
  await page.getByRole("button", { name: "Ver las 2 páginas" }).click();
  const link = page.waitForResponse((r) => r.url().endsWith("/link"));
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Abrir la página 1" }).click();
  const { url } = (await (await link).json()) as { url: string };
  await (await opened).close();
  const file = await page.request.get(url);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toContain("image/jpeg");

  const reason = "No se lee el número de la tarjeta. ¿Puedes subir otra foto?";
  await rejectRequest((await healthCard(family)).openRequest!.id, reason);
  await page.goto("/inicio");
  await expect(page.getByText("Tarjeta sanitaria", { exact: true })).toBeVisible();
  await expect(page.getByText("Rechazado. Mira el motivo.")).toBeVisible();
  // First with its button, or a row below when the group has something more urgent open, such as a renewal.
  await page.getByRole("link", { name: "Enviar otra vez" }).or(page.getByRole("link", { name: /^Tarjeta sanitaria/ })).click();
  await expect(page.getByText(`«${reason}»`)).toBeVisible();
  await page.getByRole("link", { name: "Enviar otra vez" }).click();
  await sendCard(page, 1);

  await approveRequest((await healthCard(family)).openRequest!.id);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Al día" })).toBeVisible();
  await expect(page.getByText("Rechazado", { exact: true })).toBeVisible();
  await page.goto(`/familia/${child!.id}`);
  await expect(page.getByText(/^1 de \d+ al día$/)).toBeVisible();
  await nothingPersonal(page, family);
});

test("withdrawing what was sent", async ({ page }) => {
  const family = await newFamily("Berta");
  await enter(page, family);
  const { place } = await healthCard(family);
  await page.goto(`${place}/entregar`);
  await sendCard(page, 1);
  await page.getByRole("link", { name: "Retirar el envío" }).click();
  await page.getByRole("button", { name: "Retirar el envío" }).click();
  await expect(page.getByRole("heading", { name: "Falta entregarlo" })).toBeVisible();
  expect((await healthCard(family)).openRequest).toBeUndefined();
});

test("signing for two children at once and changing one answer, with its copy", async ({ page }) => {
  const family = await newFamily("Carlota", "Dídac");
  const [first, second] = family.children;
  await enter(page, family);
  const type = (await overview(family, first!)).documents.find((d) => d.type.answerKind === "yes-no")!.type;
  await page.goto(`/firmar/${type.id}/${first!.id}/${second!.id}`);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByRole("radiogroup", { name: "Respuesta para Carlota" }).getByRole("radio", { name: "Sí, autorizo" }).click();
  await page.getByRole("radiogroup", { name: "Respuesta para Dídac" }).getByRole("radio", { name: "No autorizo" }).click();
  await page.getByRole("button", { name: "Firmar por Carlota y Dídac" }).dblclick();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  const answers = async () => {
    const all = await Promise.all([first!, second!].map((c) => overview(family, c)));
    return all.map((o) => o.documents.find((d) => d.type.id === type.id)!.signature?.answer);
  };
  expect(await answers()).toEqual(["yes", "no"]);

  await page.getByRole("link", { name: /Dídac/ }).click();
  await page.getByRole("button", { name: "Cambiar mi respuesta" }).click();
  await page.getByRole("radio", { name: "Sí, autorizo" }).click();
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  expect(await answers()).toEqual(["yes", "yes"]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar copia" }).click();
  const copy = readFileSync(await (await download).path());
  expect(copy.subarray(0, 5).toString()).toBe("%PDF-");
  await nothingPersonal(page, family);
});

test("signing for one child", async ({ page }) => {
  const family = await newFamily("Emma");
  await enter(page, family);
  const type = (await overview(family, family.children[0]!)).documents.find((d) => d.type.answerKind === "acknowledge")!.type;
  await page.goto(`/firmar/${type.id}/${family.children[0]!.id}`);
  await page.getByRole("checkbox", { name: "Emma" }).click();
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  await page.getByRole("link", { name: "Cerrar" }).click();
  await expect(page.getByRole("link", { name: new RegExp(type.name) })).toHaveCount(0);
});

test("who has no permission neither sees nor can, and is told who decides it", async ({ page }) => {
  const family = await newFamily("Greta");
  const child = family.children[0]!;
  const { documents } = await overview(family, child);
  const consent = documents.find((d) => d.type.answerKind === "yes-no")!.type;
  const { place } = await healthCard(family);
  await enter(page, family);

  await changeRights(child, ["view", "notices"]);
  await page.goto(`/firmar/${consent.id}/${child.id}`);
  await expect(page.getByRole("heading", { name: "No puedes firmar por Greta" })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.goto(`${place}/entregar`);
  await expect(page.getByTestId("files")).toHaveCount(0);
  await expect(page.locator("main").getByText("coordinación del grupo", { exact: false })).toBeVisible();

  await changeRights(child, ["notices"]);
  await page.goto("/familia");
  await expect(page.getByText("No puedes ver su ficha. Lo gestiona la coordinación del grupo.")).toBeVisible();
  for (const address of [`/familia/${child.id}`, place]) {
    await page.goto(address);
    await expect(page.locator("main").getByText(/Lo gestiona la coordinación del grupo|no está disponible/)).toBeVisible();
    await expect(page.getByText(family.surnames)).toHaveCount(0);
  }
  // The reason the group wrote is never shown.
  await expect(page.getByText("custody", { exact: false })).toHaveCount(0);
});
