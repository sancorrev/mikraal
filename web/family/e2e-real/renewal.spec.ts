import { expect, test, type Page } from "@playwright/test";
import { newParents, type Family } from "../../e2e-support/group";
import { enter, nothingPersonal, resetClock } from "./helpers";

// Package 10, 32: the renewal against the real backend. In Drago 77, whose renewal the seed already has open: opening
// Brezo's would show it to every family of the other tests. All made up. Being out of time is only tried with invented
// data (e2e/renewal.spec.ts): moving the clock months away would sign everybody out.

interface Renewal {
  renewal: { roundName: string; members: { member: { id: string; name: string }; status: string; currentStep: string; steps: Record<string, { answer: string; by: { name: string } }>; consents: { name: string; answer?: string }[] }[] };
}
const members = async (family: Family) => (await family.ask<Renewal>("/v1/family/renewal")).renewal.members;
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const group = (page: Page, name: string | RegExp) => page.getByRole("radiogroup", { name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });

/** Counts every press, as somebody with a phone would. */
function thumb(page: Page) {
  let touches = 0;
  const press = async (what: ReturnType<Page["getByRole"]>) => {
    touches++;
    await what.click();
  };
  return {
    touches: () => touches,
    button: (name: string | RegExp) => press(page.getByRole("button", { name })),
    link: (name: string | RegExp) => press(link(page, name)),
    box: (name: string) => press(page.getByRole("checkbox", { name })),
    say: (whose: string | RegExp, value: string) => press(group(page, whose).getByRole("radio", { name: value, exact: true })),
  };
}
type Thumb = ReturnType<typeof thumb>;
/** Nobody has filled them in, so leaving them so is the answer. */
async function health(page: Page, hand: Thumb, ...names: string[]) {
  for (const name of names) {
    await hand.link(`Ficha de salud de ${name}`);
    await expect(title(page, "¿Su salud sigue igual?")).toBeVisible();
    await hand.button("Dejarla sin rellenar");
    await expect(title(page, "Abre su ficha de salud")).toBeVisible();
  }
  await hand.button("Seguir");
}
/** The documents they still have to deliver, for later. */
const documentsLater = async (page: Page, hand: Thumb) => {
  await expect(page.getByText("Puedes terminar la renovación sin esto.")).toBeVisible();
  await hand.button("Dejarlo para después");
};
async function sign(page: Page, hand: Thumb, ...names: string[]) {
  const left = 2;
  for (let n = 0; n < left; n++) {
    await expect(page.getByText(`Texto ${n + 1} de ${left}`, { exact: false })).toBeVisible();
    const questions = await page.getByRole("radiogroup").count();
    expect(await page.getByRole("checkbox", { checked: true }).count()).toBe(0);
    expect(await page.getByRole("radio", { checked: true }).count()).toBe(0);
    if (questions > 0 && names.length > 1) for (const name of names) await hand.say(new RegExp(name), "Sí, autorizo");
    else if (questions > 0) await hand.say(/./, "Sí, autorizo");
    else for (const name of names) await hand.box(name);
    await hand.button(/irmar/);
  }
}

test.beforeAll(() => resetClock());

test("two children renew without changes from beginning to end, and how many presses it takes", async ({ page }) => {
  test.setTimeout(120_000);
  const heard: string[] = [];
  page.on("console", (m) => heard.push(m.text()));
  const [family] = await newParents("Drago 77", ["Aroa", "Beltrán"]);
  await enter(page, family);
  const hand = thumb(page);
  await hand.link("Renovar");
  await expect(title(page, "¿Quién continúa?")).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  for (const name of ["Aroa", "Beltrán"]) await hand.say(new RegExp(name), "Continúa");
  await hand.button("Seguir");
  await hand.say("Datos", "Sigue igual");
  await hand.button("Seguir");
  await health(page, hand, "Aroa", "Beltrán");
  await documentsLater(page, hand);
  await sign(page, hand, "Aroa", "Beltrán");
  await expect(title(page, "¿Está todo bien?")).toBeVisible();
  await hand.button("Terminar renovación");
  await expect(title(page, "Aroa y Beltrán continúan")).toBeVisible();
  expect((await members(family)).map((m) => [m.member.name, m.status])).toEqual([["Aroa", "completed"], ["Beltrán", "completed"]]);
  console.log(`Presses from the home: ${hand.touches()}`);
  expect(hand.touches()).toBeLessThanOrEqual(19);
  await nothingPersonal(page, family);
  for (const p of [family.surnames, "Aroa", "Beltrán"]) expect(heard.join("\n")).not.toContain(p);
  await link(page, "Ir al inicio").click();
  await expect(title(page, "Hola, Madre")).toBeVisible();
  await expect(link(page, "Renovar")).toHaveCount(0);
});

test("left at the health step, another session goes on right there; and «No continúa» can be taken back", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [family] = await newParents("Drago 77", ["Celia", "Dario"]);
  await enter(page, family);
  const hand = thumb(page);
  await hand.link("Renovar");
  await hand.say(/Celia/, "Continúa");
  await hand.say(/Dario/, "No continúa");
  await expect(page.getByText("Avisaremos a la secretaría, que tramita la baja.", { exact: false })).toBeVisible();
  await hand.button("Seguir");
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  expect((await members(family)).map((m) => m.status)).toEqual(["in_progress", "not_continuing"]);
  await link(page, "Volver").click();
  await expect(group(page, /Dario/).getByRole("radio", { name: "No continúa" })).toBeChecked();
  await hand.say(/Dario/, "Continúa");
  await hand.button("Seguir");
  await hand.say("Datos", "Sigue igual");
  await hand.button("Seguir");
  await link(page, "Ficha de salud de Celia").click();
  await page.getByRole("button", { name: "Dejarla sin rellenar" }).click();
  await expect(link(page, "Ficha de salud de Celia")).toContainText("Revisada por ti");
  expect((await members(family)).map((m) => m.currentStep)).toEqual(["documents", "health"]);

  const later = await browser.newContext({ locale: "es-ES", viewport: { width: 390, height: 844 } });
  const again = await later.newPage();
  await enter(again, family);
  await link(again, "Renovar").click();
  await expect(title(again, "Sigue donde lo dejaste")).toBeVisible();
  await link(again, "Seguir con salud").click();
  await expect(link(again, "Ficha de salud de Celia")).toContainText("Revisada por ti");
  await expect(link(again, "Ficha de salud de Dario")).toContainText("Falta abrirla");
  await later.close();
});

test("one guardian starts and the other, who can sign, finishes", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [mother, father] = await newParents("Drago 77", ["Eire"], ["view", "documents", "notices", "pickup"]);
  const his = await browser.newContext({ locale: "es-ES", viewport: { width: 390, height: 844 } });
  const he = await his.newPage();
  await enter(he, father, "Padre");
  const hand = thumb(he);
  await hand.link("Renovar");
  await hand.say(/Eire/, "Continúa");
  await hand.button("Seguir");
  await hand.say("Datos", "Sigue igual");
  await hand.button("Seguir");
  await health(he, hand, "Eire");
  await documentsLater(he, hand);
  // He cannot sign: who can, and nothing about why.
  await expect(title(he, "Tu parte está hecha")).toBeVisible();
  await expect(he.getByText(`Puede firmar Madre ${mother.surnames}.`, { exact: false })).toBeVisible();
  await his.close();

  await enter(page, mother);
  await link(page, "Renovar").click();
  await expect(title(page, "Padre ya ha empezado")).toBeVisible();
  await link(page, "Seguir con las firmas").click();
  await sign(page, thumb(page), "Eire");
  await page.getByRole("button", { name: "Terminar renovación" }).click();
  await expect(title(page, "Eire continúa")).toBeVisible();
  const [eire] = await members(mother);
  expect([eire!.steps.data!.by.name, eire!.status]).toEqual(["Padre", "completed"]);
});

test("the two at once: the second one sees what the other said, with the name, and decides", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [mother, father] = await newParents("Drago 77", ["Fabio"]);
  const his = await browser.newContext({ locale: "es-ES", viewport: { width: 390, height: 844 } });
  const he = await his.newPage();
  await enter(page, mother);
  await enter(he, father, "Padre");
  for (const who of [page, he]) {
    await link(who, "Renovar").click();
    await expect(title(who, "¿Quién continúa?")).toBeVisible();
  }
  await thumb(he).say(/Fabio/, "No continúa");
  await he.getByRole("button", { name: "Seguir" }).click();
  await expect(title(he, "Fabio no continúa")).toBeVisible();
  await thumb(page).say(/Fabio/, "Continúa");
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(title(page, "Padre acaba de responder a esto")).toBeVisible();
  expect((await members(mother))[0]!.steps.decision!.answer).toBe("not-continuing");
  await page.getByRole("button", { name: "Poner la mía" }).click();
  await expect(title(page, "¿Siguen igual sus datos?")).toBeVisible();
  expect((await members(mother))[0]!.steps.decision).toMatchObject({ answer: "continues", by: { name: "Madre" } });
  await his.close();
});
