import { test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { MARIO, NORA, reviewPlace, SOFIA_PRIETO } from "./inside-helpers";
import { heading, shoot } from "./shown";

// 31 of docs/diseno/app/propuestas at 390 and 360 and with text at 200 %. They are compared side by side with those images
// before being taken as good.
test.use({ timezoneId: "Europe/Madrid" });

const answer = (page: Page, card: string | RegExp, value: string) => page.getByRole("radiogroup", { name: card }).getByRole("radio", { name: value }).click();
const ready = "¿Sigue todo igual?";
async function sameHealth(page: Page, name: string) {
  await page.getByRole("link", { name: `Salud de ${name}` }).click();
  await heading(page, "¿Su salud sigue igual?");
  await page.getByRole("button", { name: "Sigue igual" }).click();
  await heading(page, ready);
}
async function halfway(page: Page) {
  await answer(page, "Datos", "Sigue igual");
  await answer(page, /Quién cuida/, "Cambiar");
}
const top = (page: Page) => page.evaluate(() => window.scrollTo(0, 0));

shoot("31-revisar", { family: "revision", at: reviewPlace, ready });
shoot("31-revisar-a-medias-b", { family: "revision", at: reviewPlace, ready, then: async (page) => { await sameHealth(page, "Nora"); await halfway(page); await top(page); } });
shoot("31-salud", { family: "revision", at: `${reviewPlace}/salud/${MARIO}`, ready: "¿Su salud sigue igual?" });
shoot("31-salud-final", {
  family: "revision", at: `${reviewPlace}/salud/${MARIO}`, ready: "¿Su salud sigue igual?",
  then: async (page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)),
});
shoot("31-salud-nunca", { family: "familia", at: `${reviewPlace}/salud/${NORA}`, ready: "¿Su salud sigue igual?" });
shoot("31-resumen", {
  family: "revision", at: reviewPlace, ready,
  then: async (page) => {
    await answer(page, "Datos", "Sigue igual");
    await answer(page, /Quién cuida/, "Sigue igual");
    await answer(page, "Documentos", "Visto");
    await sameHealth(page, "Nora");
    // As in the proposal: Mario's changes.
    await page.getByRole("link", { name: "Salud de Mario" }).click();
    await page.getByRole("button", { name: "Enviar un cambio" }).click();
    await page.getByRole("checkbox", { name: /Dieta/ }).click();
    await page.getByRole("button", { name: "Cambiar 1 cosa" }).click();
    await page.getByRole("radio", { name: "No" }).click();
    await page.getByRole("button", { name: "Seguir" }).click();
    await page.getByRole("button", { name: "Firmar y enviar" }).click();
    await page.getByRole("button", { name: "Volver a la revisión" }).click();
    await page.getByRole("link", { name: "Seguir" }).click();
    await heading(page, "¿Está todo bien?");
  },
});
const emptyAnswered = async (page: Page) => {
  await answer(page, "Datos", "Sigue igual");
  await answer(page, /Quién cuida/, "Sigue igual");
  await answer(page, "Documentos", "Visto");
  await sameHealth(page, "Mario");
  await page.getByRole("link", { name: "Salud de Nora" }).click();
  await page.getByRole("button", { name: "Dejarla sin rellenar" }).click();
  await heading(page, ready);
};
shoot("31-sin-rellenar", { family: "revision-sin-ficha", at: reviewPlace, ready, then: async (page) => { await emptyAnswered(page); await top(page); } });
shoot("31-resumen-sin-rellenar", {
  family: "revision-sin-ficha", at: reviewPlace, ready,
  then: async (page) => {
    await emptyAnswered(page);
    await page.getByRole("link", { name: "Seguir" }).click();
    await heading(page, "¿Está todo bien?");
  },
});
shoot("31-ya-respondido", { family: "revision-respondida", at: reviewPlace, ready: "Sergio ya ha respondido" });
shoot("31-de-uno", { family: "revision-de-uno", at: reviewPlace, ready });
shoot("31-de-quien", { family: "revision", at: `${reviewPlace}/elegir/datos`, ready: "¿De quién son los datos?" });
shoot("31-que-documento", { family: "revision", at: `${reviewPlace}/elegir/documentos`, ready: "¿Qué documento?" });
shoot("31-titular", { family: "revision-titular", as: SOFIA_PRIETO, at: reviewPlace, ready });
shoot("31-cerrada", { family: "familia", at: reviewPlace, ready: "Esta revisión ya no está abierta" });
shoot("31-sin-permiso", { family: "revision-sin-permiso", as: SERGIO, at: reviewPlace, ready: "No puedes responder a esta revisión" });
shoot("31-inicio", { family: "revision", at: "/inicio", ready: /Hola/ });
