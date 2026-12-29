import { test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { addPages, call, MARIO, NORA, photo, SOFIA_PRIETO } from "./inside-helpers";
import { heading, shoot } from "./shown";

// 32 of docs/diseno/app/propuestas at 390 and 360 and with text at 200 %. They are compared side by side with those images
// before being taken as good.
test.use({ timezoneId: "Europe/Madrid" });

const say = (page: Page, whose: string | RegExp, value: string) => page.getByRole("radiogroup", { name: whose }).getByRole("radio", { name: value, exact: true }).click();
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const top = (page: Page) => page.evaluate(() => window.scrollTo(0, 0));

shoot("32-inicio", { family: "renovacion", at: "/inicio", ready: /Hola/ });
shoot("32-quien", { family: "renovacion", at: "/renovar", ready: "¿Quién continúa?" });
shoot("32-quien-no", {
  family: "renovacion", at: "/renovar", ready: "¿Quién continúa?",
  then: async (page) => { await say(page, /Nora/, "Continúa"); await say(page, /Mario/, "No continúa"); await top(page); },
});
shoot("32-datos", { family: "renovacion-a-medias", at: "/renovar/datos", ready: "¿Siguen igual sus datos?" });
shoot("32-datos-de-quien", { family: "renovacion-a-medias", at: "/renovar/datos/elegir", ready: "¿De quién son los datos?" });
shoot("32-salud", { family: "renovacion-a-medias", at: "/renovar/salud", ready: "Abre su ficha de salud" });
shoot("32-salud-ficha", { family: "renovacion-a-medias", at: `/renovar/salud/${MARIO}`, ready: "¿Su salud sigue igual?" });
shoot("32-documentos", { family: "renovacion-a-medias", at: "/renovar/documentos", ready: "Un documento caduca pronto" });
shoot("32-documentos-enviado", {
  family: "renovacion-a-medias", at: "/renovar/documentos", ready: "Un documento caduca pronto",
  then: async (page) => {
    await page.getByRole("link", { name: "Enviar uno nuevo" }).click();
    await addPages(page, photo());
    await page.locator("input[type=date]").fill("2030-11-30");
    await press(page, "Enviar");
    await heading(page, "Los documentos están al día");
  },
});
shoot("32-firmas", { family: "renovacion-firmas", at: "/renovar/firmas", ready: "Normas del grupo" });
shoot("32-firmas-imagen", {
  family: "renovacion-firmas", at: "/renovar/firmas", ready: "Normas del grupo",
  then: async (page) => { for (const name of ["Nora", "Mario"]) await page.getByRole("checkbox", { name }).click(); await press(page, /irmar/); await heading(page, "Derechos de imagen"); },
});
shoot("32-firmas-hechas", { family: "renovacion-resumen", at: "/renovar/firmas", ready: "Los textos ya están firmados" });
shoot("32-resumen", { family: "renovacion-resumen", at: "/renovar/resumen", ready: "¿Está todo bien?" });
shoot("32-terminada", { family: "renovacion-terminada", at: "/renovar", ready: "Nora y Mario continúan" });
shoot("32-no-continuan", { family: "renovacion-no-continua", at: "/renovar", ready: "Nora y Mario no continúan" });
shoot("32-seguir", { family: "renovacion-a-medias", at: "/renovar", ready: "Sigue donde lo dejaste" });
shoot("32-seguir-otro", { family: "renovacion-otro", at: "/renovar", ready: "Sergio ya ha empezado" });
shoot("32-sin-firma", { family: "renovacion-sin-firma", as: SERGIO, at: "/renovar", ready: "Tu parte está hecha" });
shoot("32-cambio-otro", {
  family: "renovacion-a-medias", at: "/renovar/quien", ready: "¿Quién continúa?",
  // The hour it happened is the present one.
  now: (page) => [page.getByText(/^(Nora y Mario|Nora|Mario) · Hoy, /)],
  then: async (page) => {
    for (const memberId of [NORA, MARIO]) await call(page, "POST", "/v1/dev/family", { renewal: { memberId, step: "documents", answer: "later" } });
    await call(page, "POST", "/v1/dev/family", { renewal: { memberId: MARIO, step: "decision", answer: "not-continuing" } });
    await call(page, "POST", "/v1/dev/family", { renewal: { memberId: MARIO, step: "decision", answer: "continues" } });
    await say(page, /Mario/, "No continúa");
    await press(page, "Seguir");
    await heading(page, "Sergio acaba de responder a esto");
  },
});
shoot("32-titular", { family: "renovacion-titular", as: SOFIA_PRIETO, at: "/renovar", ready: "¿Sigues en Brezo 214?" });
shoot("32-titular-seguir", { family: "renovacion-titular-a-medias", as: SOFIA_PRIETO, at: "/renovar", ready: "Tu renovación está a medias" });
shoot("32-cerrada", { family: "renovacion-cerrada", at: "/renovar", ready: "El plazo terminó el jue 30 sep" });
shoot("32-sin-permiso", { family: "renovacion-sin-permiso", as: SERGIO, at: "/renovar", ready: "No puedes hacer esta renovación" });
shoot("32-ninguna", { family: "familia", at: "/renovar", ready: "No hay ninguna renovación abierta" });
