import type { Page } from "@playwright/test";
import { ANNOUNCEMENT, ASSEMBLY, SOFIA_PRIETO, TROOP_NOTICE } from "./inside-helpers";
import { shoot } from "./shown";

// 33 of docs/diseno/app/propuestas. The people and what they write are invented.

/** The day of the proposals, only for the browser. */
const on = "2026-11-05T19:30:00+01:00";
const board = "/avisos";
const camp = `/avisos/tablon/${ANNOUNCEMENT}`;
const bottom = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

shoot("33-avisos", { family: "avisos", at: board, ready: "Tablón", on });
shoot("33-avisos-abajo", { family: "avisos", at: board, ready: "Tablón", on, then: bottom });
shoot("33-anteriores", {
  family: "avisos", at: board, ready: "Tablón", on,
  then: async (page) => {
    await page.getByRole("button", { name: "Ver los anteriores" }).click();
    await page.getByRole("heading", { name: "Anteriores" }).scrollIntoViewIfNeeded();
  },
});
shoot("33-vacio", { family: "avisos-vacio", at: board, ready: "Avisos", on });
shoot("33-vacio-hijo", { family: "avisos-de-uno", at: board, ready: "De cada sección", on, then: (page) => page.getByRole("radio", { name: "Mario" }).click().then(() => page.getByRole("heading", { name: "Nada para Mario" }).waitFor()) });
shoot("33-sin-permiso", { family: "avisos-sin-permiso", at: board, ready: "No recibes los avisos", on });
shoot("33-sin-grupo", { family: "sin-grupo", at: board, ready: "Avisos", on });
shoot("33-aviso", { family: "avisos", at: `/avisos/${TROOP_NOTICE}`, ready: "Tropa", on });
shoot("33-anuncio", { family: "avisos", at: camp, ready: "Acampada de otoño", on });
shoot("33-anuncio-abajo", { family: "avisos", at: camp, ready: "Acampada de otoño", on, then: bottom });
shoot("33-anuncio-con-hora", { family: "avisos", at: `/avisos/tablon/${ASSEMBLY}`, ready: "Asamblea de familias", on });
shoot("33-anuncio-confirmado", { family: "avisos-confirmado", at: camp, ready: "Acampada de otoño", on, then: bottom });
shoot("33-anuncio-cambiado", { family: "avisos-cambiado", at: camp, ready: "Acampada de otoño", on });
shoot("33-inicio", { family: "avisos", at: "/inicio", ready: "En el tablón", on });
shoot("33-inicio-abajo", { family: "avisos", at: "/inicio", ready: "En el tablón", on, then: bottom });
shoot("33-titular", { family: "avisos-titular", at: board, ready: "Tablón", on, as: SOFIA_PRIETO });
