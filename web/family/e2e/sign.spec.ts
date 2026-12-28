import { expect, test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { call, documents, GROUP_RULES, IMAGE_RIGHTS, inside, MARIO, NORA } from "./inside-helpers";

// Package 06: reading and signing (19), for several children (25), and «Firmado».

const one = `/firmar/${IMAGE_RIGHTS}/${MARIO}`;
const both = `/firmar/${IMAGE_RIGHTS}/${NORA}/${MARIO}`;
const answers = (page: Page, name: string) => page.getByRole("radiogroup", { name: `Respuesta para ${name}` });
function signatures(page: Page) {
  const sent: { items: { id: string; memberId: string; answer?: string }[]; sha256: string; versionId: string }[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().endsWith("/family/signatures") && sent.push(r.postDataJSON()));
  return sent;
}

test("neither answer comes chosen, both look the same, and signing takes two presses", async ({ page }) => {
  await inside(page, "familia");
  const sent = signatures(page);
  await page.goto(one);
  const [yes, no] = [page.getByRole("radio", { name: "Sí, autorizo" }), page.getByRole("radio", { name: "No autorizo" })];
  await expect(yes).toHaveAttribute("aria-checked", "false");
  await expect(no).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("button", { name: "Elige una respuesta" })).toBeDisabled();
  const look = (radio: typeof yes) =>
    radio.evaluate((e) => {
      const { width, height } = e.getBoundingClientRect();
      const { backgroundColor, color, font, padding } = getComputedStyle(e);
      return { width: Math.round(width), height: Math.round(height), backgroundColor, color, font, padding };
    });
  expect(await look(yes)).toEqual(await look(no));
  // The arrows only move: they never choose.
  await yes.focus();
  await page.keyboard.press("ArrowRight");
  await expect(no).toBeFocused();
  await expect(no).toHaveAttribute("aria-checked", "false");

  await no.click();
  expect(sent).toHaveLength(0);
  await page.getByRole("button", { name: "Firmar", exact: true }).dblclick();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeFocused();
  await expect(page.getByText("No autorizo")).toBeVisible();
  await expect(page.getByText("Carla Molina Ruiz")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(problemsWith("NewSignatures", sent[0])).toEqual([]);
  // Exactly the text the server gave.
  const text = await call<{ sha256: string; versionId: string }>(page, "GET", `/v1/family/documents/${IMAGE_RIGHTS}/text?memberId=${MARIO}`);
  expect(sent[0]).toMatchObject({ sha256: text.sha256, versionId: text.versionId });
});

test("changing the answer starts from nothing and adds another signature", async ({ page }) => {
  await inside(page, "familia");
  const sent = signatures(page);
  await page.goto(`/firmar/${IMAGE_RIGHTS}/${NORA}`);
  await expect(page.getByText("Sí, autorizo")).toBeVisible();
  await page.getByRole("button", { name: "Cambiar mi respuesta" }).click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByRole("radio", { name: "No autorizo" }).click();
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  await expect(page.getByText("No autorizo")).toBeVisible();
  expect(sent).toHaveLength(1);
});

test("the copy is downloaded, with a name that says nothing about who", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`/firmar/${IMAGE_RIGHTS}/${NORA}`);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar copia" }).click();
  expect((await download).suggestedFilename()).toBe("copia-de-la-firma.pdf");
});

test("if the group changed the text meanwhile, nothing is signed and it has to be read again", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(one);
  await page.getByRole("radio", { name: "Sí, autorizo" }).click();
  await call(page, "POST", "/v1/dev/family", { newVersionOf: IMAGE_RIGHTS });
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(page.getByText("El grupo ha cambiado este texto y no se ha firmado nada.", { exact: false })).toBeVisible();
  await expect(page.getByText("Texto nuevo de la versión de prueba.")).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Elige una respuesta" })).toBeDisabled();
});

test("a lost answer is sent again with the same id, and there is one signature", async ({ page }) => {
  await inside(page, "familia");
  const sent = signatures(page);
  let lost = false;
  await page.route("**/family/signatures", async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    return route.abort();
  });
  await page.goto(one);
  await page.getByRole("radio", { name: "Sí, autorizo" }).click();
  const sign = page.getByRole("button", { name: "Firmar", exact: true });
  await sign.click();
  await expect(page.locator("main").getByRole("alert").or(page.getByText("Sin conexión", { exact: false })).first()).toBeVisible();
  await sign.click();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  expect(sent[1]).toEqual(sent[0]);
});

test("for several, each one has its own answer, and it can be only for one", async ({ page }) => {
  await inside(page, "firmar-varios");
  const sent = signatures(page);
  await page.goto(both);
  await answers(page, "Nora").getByRole("radio", { name: "Sí, autorizo" }).click();
  // Nothing passes from one to the other.
  await expect(answers(page, "Mario").getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Firmar solo por Nora" })).toBeVisible();
  await answers(page, "Mario").getByRole("radio", { name: "No autorizo" }).click();
  await page.getByRole("button", { name: "Firmar por Nora y Mario" }).click();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Nora\s*Sí, autorizo/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Mario\s*No autorizo/ })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.items.map((i) => [i.memberId, i.answer])).toEqual([[NORA, "yes"], [MARIO, "no"]]);
  expect(new Set(sent[0]!.items.map((i) => i.id)).size).toBe(2);
});

test("signing for one of two says who is left, and goes on with them", async ({ page }) => {
  await inside(page, "firmar-varios");
  await page.goto(both);
  await answers(page, "Nora").getByRole("radio", { name: "Sí, autorizo" }).click();
  await page.getByRole("button", { name: "Firmar solo por Nora" }).click();
  await expect(page.getByText("Derechos de imagen: te queda firmar por Mario.")).toBeVisible();
  await page.getByRole("button", { name: "Firmar por Mario" }).click();
  await expect(page.getByText("Mario · Ronda 2026–27")).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("what is only read is signed by marking for whom, and nobody comes marked", async ({ page }) => {
  await inside(page, "firmar-varios");
  const sent = signatures(page);
  await page.goto(`/firmar/${GROUP_RULES}/${NORA}/${MARIO}`);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Marca por quién firmas" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Nora" }).click();
  await page.getByRole("checkbox", { name: "Mario" }).click();
  await page.getByRole("button", { name: "Firmar por Nora y Mario" }).click();
  await expect(page.getByRole("heading", { name: "Firmado" })).toBeVisible();
  expect(sent[0]!.items.every((i) => !("answer" in i))).toBe(true);
});

test("who cannot sign can read it, and is told who can", async ({ page }) => {
  await inside(page, "sin-permiso", SERGIO);
  await page.goto(one);
  await expect(page.getByRole("heading", { name: "Derechos de imagen" })).toBeVisible();
  await expect(page.getByText("Puede hacerlo Carla Molina Ruiz.", { exact: false })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Firmar|Elige/ })).toHaveCount(0);
});

test("without a connection the text is read but not signed", async ({ page, context }) => {
  await inside(page, "familia");
  await page.goto(one);
  await page.getByRole("radio", { name: "Sí, autorizo" }).click();
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Puedes leer el texto", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Firmar", exact: true })).toBeDisabled();
  await context.setOffline(false);
});

test("the cross goes back to where the person was, or home if they came from outside", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(documents(NORA));
  await page.getByRole("link", { name: /Derechos de imagen/ }).click();
  await page.waitForURL("**/firmar/**");
  await page.getByRole("link", { name: "Cerrar" }).click();
  await page.waitForURL(`**${documents(NORA)}`);
});
