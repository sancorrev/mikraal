import { expect, test } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import {
  ANA, CANCELLED, documents, EXPIRED, HOLDER_INVITATION, IMAGE_RIGHTS, INVITATION, invitationPlace, inside, noViolations, OTHER_EMAIL, SOFIA, SOFIA_PRIETO, TOO_YOUNG, USED,
} from "./inside-helpers";
import { settle } from "./screen-checks";
import { heading, shoot, type Shown } from "./shown";

// 20 to 23 and the own record of 16 with the example data of docs/diseno/app/propuestas, as inside-screens.spec.ts.
test.use({ timezoneId: "Europe/Madrid" });

const sofia = { as: SOFIA_PRIETO };
const carla = { email: "carla.molina@example.com" };
const screens: Record<string, Shown> = {
  "20-familia": { family: "familia", at: "/familia", ready: "Tu familia", then: (page) => expect(page.getByText("Te tocan 2 cosas")).toBeVisible() },
  "20-sin-permiso": { family: "sin-permiso", at: "/familia", ready: "Mario", as: SERGIO },
  "20-sin-grupo": { family: "sin-grupo", at: "/familia", ready: "Tu familia" },
  "20-documentos-sin-cargar": { family: "documentos-sin-cargar", at: "/familia", ready: "Tu familia", then: (page) => expect(page.getByText("Mario")).toBeVisible() },
  "20-invitacion-otro-grupo": { family: "invitacion-otro-grupo", at: "/familia", ready: "Tienes una invitación" },
  "20-titular": { family: "titular", at: "/familia", ready: "Quién puede actuar por mí", ...sofia, then: (page) => expect(page.getByRole("link", { name: "Mi ficha" })).toBeVisible() },
  "20-titular-con-hijos": { family: "titular-con-hijos", at: "/familia", ready: "Tu familia", then: (page) => expect(page.getByText("Te toca 1 cosa")).toHaveCount(2) },
  "20-mis-datos": { ...carla, family: "familia", at: "/familia/mis-datos", ready: "Tus datos" },
  "20-mis-datos-error": {
    ...carla, family: "familia", at: "/familia/mis-datos", ready: "Tus datos",
    then: async (page) => {
      await page.getByLabel("Apellidos").fill("");
      await page.getByLabel("Móvil").fill("12");
      await page.getByRole("button", { name: "Guardar" }).click();
      await page.getByRole("heading", { name: "Tus datos" }).click();
    },
  },
  "21-seguridad": { family: "familia", at: "/familia/seguridad", ready: "Seguridad" },
  "21-cerrar-sesion": { family: "familia", at: "/familia/cerrar-sesion", ready: "¿Dónde cierras la sesión?" },
  "21-cerrar-todas": {
    family: "familia", at: "/familia/cerrar-sesion", ready: "¿Dónde cierras la sesión?",
    then: async (page) => {
      await page.getByRole("radio", { name: /En todos/ }).click();
      await expect(page.getByRole("button", { name: "Cerrar todas las sesiones" })).toBeVisible();
    },
  },
  "22-invitacion": { family: "invitacion", at: invitationPlace(INVITATION), ready: "Brezo 214", as: SERGIO },
  "22-invitacion-titular": { family: "invitacion-titular", at: invitationPlace(HOLDER_INVITATION), ready: "Brezo 214", ...sofia },
  "22-no-son": { family: "invitacion", at: `${invitationPlace(INVITATION)}/rechazar`, ready: "¿No son tus hijos?", as: SERGIO },
  "22-no-soy-yo": { family: "invitacion-titular", at: `${invitationPlace(HOLDER_INVITATION)}/rechazar`, ready: "¿No eres tú?", ...sofia },
  "22-avisado": {
    family: "invitacion", at: `${invitationPlace(INVITATION)}/rechazar`, ready: "¿No son tus hijos?", as: SERGIO,
    then: async (page) => {
      await page.getByRole("button", { name: "Avisar a la secretaría" }).click();
      await heading(page, "Gracias por avisar");
    },
  },
  "22-caducada": { ...carla, family: "sin-grupo", at: invitationPlace(EXPIRED), ready: "Esta invitación ha caducado" },
  "22-usada": { ...carla, family: "sin-grupo", at: invitationPlace(USED), ready: "Esta invitación ya se usó" },
  "22-anulada": { ...carla, family: "sin-grupo", at: invitationPlace(CANCELLED), ready: "El grupo ha anulado esta invitación" },
  "22-otro-correo": { ...carla, family: "sin-grupo", at: invitationPlace(OTHER_EMAIL), ready: "Esta invitación es para otro correo" },
  "22-menor": {
    family: "invitacion-titular", at: invitationPlace(TOO_YOUNG), ready: "Brezo Alto 61", ...sofia,
    then: async (page) => {
      await page.getByRole("button", { name: "Unirme a Brezo Alto 61" }).click();
      await heading(page, "Podrás aceptarla cuando cumplas 18");
    },
  },
  "22-sin-invitacion": { ...carla, family: "sin-grupo", at: "/invitaciones", ready: "No hay ninguna invitación" },
  "23-elegir-grupo": { family: "varios-grupos", at: "/inicio", ready: "¿Qué grupo abrimos?" },
  "23-cambiar-grupo": {
    family: "varios-grupos", at: "/inicio", ready: "¿Qué grupo abrimos?",
    then: async (page) => {
      await page.getByRole("button", { name: /Brezo 214/ }).click();
      await page.getByRole("link", { name: "Familia" }).click();
      await page.getByRole("link", { name: /Cambiar/ }).click();
      await expect(page.getByText("Lo tienes abierto")).toBeVisible();
    },
  },
  "23-familia-varios-grupos": {
    family: "varios-grupos", at: "/inicio", ready: "¿Qué grupo abrimos?",
    then: async (page) => {
      await page.getByRole("button", { name: /Brezo 214/ }).click();
      await page.getByRole("link", { name: "Familia" }).click();
      await expect(page.getByText("Nora")).toBeVisible();
    },
  },
  "16-titular": { family: "titular-con-hijos", at: "/familia/yo", ready: "Quién puede actuar por mí", then: (page) => expect(page.getByText("3 de 4 al día")).toBeVisible() },
  "16-titular-documentos": { family: "titular", at: documents("yo"), ready: "Tus documentos", ...sofia },
  "16-titular-quien-actua": { family: "titular", at: `/familia/yo/actuar/${ANA}`, ready: "¿Qué puede hacer Ana por ti?", ...sofia },
  "19-titular-consentimiento": { family: "titular", at: `/firmar/${IMAGE_RIGHTS}/${SOFIA}`, ready: "Derechos de imagen", ...sofia },
};
for (const [name, shown] of Object.entries(screens)) shoot(name, shown);

test("without a connection, an invitation says so and does not let it be answered", async ({ page, context }) => {
  await inside(page, "invitacion", SERGIO);
  await page.goto(invitationPlace(INVITATION));
  await heading(page, "Brezo 214");
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Para responder a la invitación hace falta internet.")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("22-sin-conexion.png");
  await noViolations(page);
});
