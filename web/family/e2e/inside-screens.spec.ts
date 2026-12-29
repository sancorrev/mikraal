import { expect, test, type Page } from "@playwright/test";
import { sentApplication, SERGIO } from "./application-helpers";
import { setScenario } from "./account-helpers";
import {
  addPages, documentPlace, documents, GROUP_RULES, HEALTH_CARD, IDENTITY, IMAGE_RIGHTS, inside, MARIO, noViolations, NORA, photo,
} from "./inside-helpers";
import { settle } from "./screen-checks";
import { heading, shoot, type Shown } from "./shown";

// 15 to 19 and 24 to 26 (20 to 23 are in family-screens.spec.ts) with the example data of docs/diseno/app/propuestas, as regression references. Each one also has
// to pass axe, have targets of 48, and hold with text at 200 %.
test.use({ timezoneId: "Europe/Madrid" });

const chooseBoth = async (page: Page) => {
  const nora = page.getByRole("radiogroup", { name: "Respuesta para Nora" });
  const mario = page.getByRole("radiogroup", { name: "Respuesta para Mario" });
  await nora.getByRole("radio", { name: "Sí, autorizo" }).click();
  await mario.getByRole("radio", { name: "No autorizo" }).click();
};
const cardPages = async (page: Page) => {
  await addPages(page, photo(), photo());
  await expect(page.getByText("Página 2")).toBeVisible();
  await page.getByLabel("Caduca el").fill("2028-06-30");
};

const screens: Record<string, Shown> = {
  "15a-inicio": { family: "familia", at: "/inicio", ready: "Hola, Carla" },
  "15a-al-dia": { family: "al-dia", at: "/inicio", ready: "Hola, Carla" },
  "15a-sin-cargar": { family: "area-caida", at: "/inicio", ready: "Hola, Carla" },
  "15a-muchos": { family: "muchos-pendientes", at: "/inicio", ready: "Hola, Carla" },
  "26-sin-grupo": { family: "sin-grupo", at: "/inicio", ready: "Hola, Carla" },
  "26-invitacion": { family: "invitacion", at: "/inicio", ready: "Hola, Sergio", as: SERGIO },
  "16-ficha": { family: "familia", at: `/familia/${NORA}`, ready: "Quién cuida de Nora", then: (page) => expect(page.getByText("3 de 4 al día")).toBeVisible() },
  "17-documentos": { family: "familia", at: documents(NORA), ready: "Documentos de Nora" },
  "17-documentos-mario": { family: "familia", at: documents(MARIO), ready: "Documentos de Mario" },
  "18-entregar-vacio": { family: "familia", at: `${documentPlace(NORA, HEALTH_CARD)}/entregar`, ready: "Tarjeta sanitaria" },
  "18-entregar": { family: "familia", at: `${documentPlace(NORA, HEALTH_CARD)}/entregar`, ready: "Tarjeta sanitaria", then: cardPages },
  "18-subiendo": {
    halfway: true, family: "familia", at: `${documentPlace(NORA, HEALTH_CARD)}/entregar`, ready: "Tarjeta sanitaria",
    then: async (page) => {
      await cardPages(page);
      // The store never answers: it stays halfway.
      await page.route("**/fake/storage/**", () => {});
      await page.getByRole("button", { name: "Enviar documento" }).click();
      await expect(page.getByRole("button", { name: "Cancelar el envío" })).toBeVisible();
    },
  },
  "18-entregar-error": {
    family: "familia", at: `${documentPlace(NORA, HEALTH_CARD)}/entregar`, ready: "Tarjeta sanitaria",
    then: async (page) => {
      await cardPages(page);
      let first = true;
      await page.route("**/fake/storage/**", (route) => {
        if (!first) return route.abort();
        first = false;
        return route.continue();
      });
      await page.getByRole("button", { name: "Enviar documento" }).click();
      await heading(page, "Falta por subir una foto");
    },
  },
  "19-consentimiento": { family: "familia", at: `/firmar/${IMAGE_RIGHTS}/${MARIO}`, ready: "Derechos de imagen" },
  "19-elegida": {
    family: "familia", at: `/firmar/${IMAGE_RIGHTS}/${MARIO}`, ready: "Derechos de imagen",
    then: (page) => page.getByRole("radio", { name: "No autorizo" }).click(),
  },
  "19-sin-derecho": { family: "sin-permiso", at: `/firmar/${IMAGE_RIGHTS}/${MARIO}`, ready: "No puedes firmar por Mario", as: SERGIO },
  "19-firmado": { family: "familia", at: `/firmar/${IMAGE_RIGHTS}/${NORA}`, ready: "Firmado" },
  "24-en-revision": { family: "familia", at: documentPlace(MARIO, HEALTH_CARD), ready: "En revisión" },
  "24-al-dia": { family: "documento-al-dia", at: documentPlace(NORA, HEALTH_CARD), ready: "Al día" },
  "24-por-caducar": { family: "caduca-pronto", at: documentPlace(NORA, HEALTH_CARD), ready: "Caduca el 30 nov" },
  "24-caducado": { family: "caducado", at: documentPlace(NORA, HEALTH_CARD), ready: "Caducado" },
  "24-caducado-en-revision": { family: "caducado-en-revision", at: documentPlace(NORA, HEALTH_CARD), ready: "El nuevo, en revisión" },
  "24-rechazado": { family: "familia", at: documentPlace(NORA, HEALTH_CARD), ready: "Historial" },
  "24-falta": { family: "familia", at: documentPlace(MARIO, IDENTITY), ready: "Falta entregarlo" },
  "24-retirar": { family: "familia", at: `${documentPlace(MARIO, HEALTH_CARD)}/retirar`, ready: "¿Retirar el envío?" },
  "25-firmar-varios": { family: "firmar-varios", at: `/firmar/${IMAGE_RIGHTS}/${NORA}/${MARIO}`, ready: "Derechos de imagen" },
  "25-elegidas": { family: "firmar-varios", at: `/firmar/${IMAGE_RIGHTS}/${NORA}/${MARIO}`, ready: "Derechos de imagen", then: chooseBoth },
  "25-firmado": {
    now: (page) => [page.locator("dd").filter({ hasText: /\d\d:\d\d$/ })], family: "firmar-varios", at: `/firmar/${IMAGE_RIGHTS}/${NORA}/${MARIO}`, ready: "Derechos de imagen",
    then: async (page) => {
      await chooseBoth(page);
      await page.getByRole("button", { name: "Firmar por Nora y Mario" }).click();
      await heading(page, "Firmado");
    },
  },
  "25-normas": { family: "firmar-varios", at: `/firmar/${GROUP_RULES}/${NORA}/${MARIO}`, ready: "¿Por quién firmas?" },
  "entregar-de-quien": { family: "firmar-varios", at: `/entregar/${IDENTITY}/${NORA}/${MARIO}`, ready: "¿De quién?" },
  "pronto-renovacion": { family: "familia", at: "/pronto/renovacion", ready: "Pronto, aquí" },
};

for (const [name, shown] of Object.entries(screens)) shoot(name, shown);

test("26 · with an application sent", async ({ page }) => {
  await inside(page, "sin-grupo");
  await sentApplication(page);
  await page.goto("/inicio");
  await expect(page.getByText("Plaza para Nora")).toBeVisible();
  await expect(page.getByText("Ahora le toca al grupo")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("26-solicitud.png", { mask: [page.getByText(/Enviada el/)] });
  // The draft is still on the device, as when the answer to sending it gets lost: it is not offered again.
  await expect(page.getByRole("link", { name: "Seguir con la solicitud" })).toHaveCount(0);
  await noViolations(page);
});

test("a home that could not load", async ({ page }) => {
  await inside(page, "familia");
  await setScenario(page, "error");
  await page.goto("/inicio");
  await expect(page.getByRole("button", { name: /Volver a cargar|Intentarlo otra vez/ })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("inicio-error.png");
  await noViolations(page, false);
});
