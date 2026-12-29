import type { Page } from "@playwright/test";
import { shoot } from "./shown";

// 34 of docs/diseno/app/propuestas. The phone is an invented one: real push needs Google's or Apple's servers.

const ask = "/avisos/activar";
const how = "/avisos/como-te-avisamos";
const turnOn = async (page: Page) => {
  await page.getByRole("button", { name: "Activar en este móvil" }).click();
  await page.getByText("Avisos activos en este móvil").waitFor();
};

shoot("34-permiso", { family: "movil-sin-activar", at: ask, ready: "¿Te avisamos en el móvil?" });
shoot("34-permiso-sin-correo", { family: "movil-sin-correo", at: ask, ready: "¿Te avisamos en el móvil?" });
shoot("34-iphone", { family: "movil-iphone", at: ask, ready: "Primero, añade mikraal a tu pantalla" });
shoot("34-denegado", { family: "movil-bloqueado", at: ask, ready: "Este móvil tiene los avisos bloqueados" });
shoot("34-preferencias", { family: "movil-con-preferencias", at: how, ready: "Lo que te piden", then: turnOn });
shoot("34-preferencias-minimo", { family: "movil-con-preferencias", at: how, ready: "Lo que te piden", then: async (page) => {
    await turnOn(page);
    await page.getByRole("checkbox", { name: "Cambios en su ficha: Correo" }).click();
    await page.getByText("Aquí tiene que quedar uno.").scrollIntoViewIfNeeded();
  },
});
shoot("34-preferencias-sin-activar", { family: "movil-sin-activar", at: how, ready: "Este móvil no recibe avisos" });
shoot("34-preferencias-sin-correo", { family: "movil-sin-correo", at: how, ready: "Este móvil no recibe avisos" });
shoot("34-preferencias-sin-clave", { family: "avisos", at: how, ready: "Por ahora avisamos por correo" });
shoot("34-preferencias-no-puede", { family: "movil-no-puede", at: how, ready: "Este navegador no puede recibir avisos" });
shoot("34-preferencias-iphone", { family: "movil-iphone", at: how, ready: "Este iPhone aún no recibe avisos" });
shoot("34-preferencias-bloqueado", { family: "movil-bloqueado", at: how, ready: "Este móvil tiene los avisos bloqueados" });
shoot("34-otro-grupo", { family: "varios-grupos", at: "/abrir#screen=notice&groupId=0193f1a0-0000-7000-8000-000000000061", ready: "¿Qué grupo abrimos?", then: (page) => page.getByRole("button", { name: /Brezo 214/ }).click().then(() => page.getByRole("heading", { name: "Es de otro grupo" }).waitFor()) });
shoot("34-sin-acceso", { family: "avisos", at: "/abrir#screen=notice&groupId=0193f1a0-0000-7000-a000-0000000000ff", ready: "No puedes ver este aviso" });
