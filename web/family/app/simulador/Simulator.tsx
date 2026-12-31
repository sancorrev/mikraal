"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { OptionGroup } from "@/components/controls";
import { Button, ButtonLink, Headline, Notice, Subtitle } from "@/components/ui";
import { access } from "@/lib/access";
import { FAMILIES, type FamilyName } from "@/lib/fake/family/names";
import { parseScenario, SCENARIO_COOKIE, SCENARIOS, type Scenario } from "@/lib/fake/scenario";

const LABELS: Record<Scenario, string> = {
  normal: "Normal",
  lento: "Lento (2,5 s)",
  error: "Falla",
  "sin-conexion": "Sin conexión",
};

const FAMILY_LABELS: Record<FamilyName, string> = {
  "sin-grupo": "Sin grupo",
  familia: "Nora y Mario, con pendientes",
  "al-dia": "Todo al día",
  "muchos-pendientes": "Muchos pendientes",
  "area-caida": "Un área sin cargar",
  "documentos-sin-cargar": "Documentos sin cargar",
  "sin-permiso": "Sin permiso para firmar",
  "firmar-varios": "Firmar por los dos",
  "documento-al-dia": "Documento al día",
  "caduca-pronto": "Tarjeta que caduca pronto",
  caducado: "Tarjeta caducada",
  "caducado-en-revision": "Caducada y otra en revisión",
  invitacion: "Con una invitación",
  "invitacion-titular": "Invitación a llevar su ficha",
  "invitacion-otro-grupo": "Con grupo e invitación a otro",
  "varios-grupos": "En dos grupos",
  titular: "Lleva su propia ficha",
  "titular-con-hijos": "Su ficha y la de sus hijos",
  "salud-rellenada": "Salud rellenada",
  "salud-en-revision": "Salud: un cambio en revisión",
  "salud-ajustada": "Salud: el grupo cambió algo",
  "salud-rechazada": "Salud: un cambio rechazado",
  "salud-ilegible": "Salud: lo anterior no se puede leer",
  "salud-solo-ver": "Salud: solo verla",
  "datos-en-revision": "Datos: un cambio en revisión",
  "datos-en-parte": "Datos: aprobado en parte",
  "datos-rechazados": "Datos: no aprobado",
  "datos-aprobados": "Datos: aprobado",
  "revision": "Revisión: por responder",
  "revision-de-uno": "Revisión: falta un hijo",
  "revision-respondida": "Revisión: ya respondida",
  "revision-sin-permiso": "Revisión: sin permiso",
  "revision-titular": "Revisión: titular",
  "revision-sin-ficha": "Revisión: salud sin rellenar",
  "renovacion": "Renovación: por empezar",
  "renovacion-a-medias": "Renovación: a medias",
  "renovacion-otro": "Renovación: la empezó el otro tutor",
  "renovacion-firmas": "Renovación: faltan las firmas",
  "renovacion-resumen": "Renovación: solo falta terminar",
  "renovacion-sin-firma": "Renovación: no puede firmar",
  "renovacion-terminada": "Renovación: terminada",
  "renovacion-no-continua": "Renovación: no continúan",
  "renovacion-sin-permiso": "Renovación: sin permiso",
  "renovacion-cerrada": "Renovación: fuera de plazo",
  "renovacion-titular": "Renovación: titular",
  "renovacion-titular-a-medias": "Renovación: titular, a medias",
  "avisos": "Avisos: con novedades",
  "avisos-confirmado": "Avisos: ya confirmado",
  "avisos-cambiado": "Avisos: cambió tras confirmarlo",
  "avisos-vacio": "Avisos: ninguno",
  "avisos-de-uno": "Avisos: solo de una sección",
  "avisos-muchos": "Avisos: muchos",
  "avisos-sin-permiso": "Avisos: no los recibe",
  "avisos-titular": "Avisos: titular",
  "actividades": "Actividades: el calendario entero",
  "actividades-con-plaza": "Actividades: Nora tiene plaza",
  "actividades-los-dos": "Actividades: los dos tienen plaza",
  "actividades-completa": "Actividades: ruta completa",
  "actividades-los-dos-esperan": "Actividades: acampada completa",
  "actividades-en-espera": "Actividades: Nora en espera",
  "actividades-cerradas": "Actividades: plazo terminado",
  "actividades-sin-permiso": "Actividades: sin permiso",
  "actividades-vacio": "Actividades: ninguna",
  "actividades-de-uno": "Actividades: solo de Tropa",
  "actividades-titular": "Actividades: titular",
  "actividades-titular-con-hijos": "Actividades: titular y sus hijos",
  "pagos": "Pagos: tres por pagar",
  "pagos-atencion": "Pagos: fuera de plazo y otro justificante",
  "pagos-al-dia": "Pagos: al día",
  "pagos-cuenta-cambiada": "Pagos: la cuenta ha cambiado",
  "pagos-sin-cuenta": "Pagos: el grupo no tiene cuenta",
  "pagos-de-otra-persona": "Pagos: justificante de otra persona",
  "pagos-sin-permiso": "Pagos: sin permiso",
  "pagos-titular": "Pagos: titular",
  plazos: "Pagos a plazos",
  pedidos: "Pedidos: sin pedir nada",
  "pedido-hecho": "Pedidos: el de Nora, hecho",
  "pedido-terminado": "Pedidos: pagado, por entregar",
  "pedidos-titular": "Pedidos: titular",
  "movil-sin-activar": "Móvil: sin preguntar",
  "movil-dice-no": "Móvil: dirá que no",
  "movil-con-preferencias": "Móvil: con preferencias elegidas",
  "movil-bloqueado": "Móvil: bloqueado",
  "movil-iphone": "Móvil: iPhone sin instalar",
  "movil-no-puede": "Móvil: no puede",
  "movil-sin-correo": "Móvil: sin correo y sin activar",
  "privacidad": "Privacidad: nada pedido",
  "privacidad-sin-permiso": "Privacidad: no puede pedir la baja de Mario",
  "privacidad-peticion": "Privacidad: baja pedida",
  "privacidad-peticion-otro": "Privacidad: baja pedida por el otro tutor",
  "privacidad-aceptada": "Privacidad: borrado aceptado",
  "privacidad-rechazada": "Privacidad: baja no aceptada",
  "privacidad-terminada": "Privacidad: baja terminada",
  "privacidad-copia-preparando": "Privacidad: copia preparándose",
  "privacidad-copia-lista": "Privacidad: copia lista",
  "privacidad-copia-incompleta": "Privacidad: copia incompleta",
  "privacidad-copia-caducada": "Privacidad: copia caducada",
  "privacidad-copia-error": "Privacidad: copia con error",
  "privacidad-unico-tutor": "Privacidad: único tutor de Mario",
};

/** A tool for trying the screens, in Spanish because only the team sees it. Not a designed screen. */
export function Simulator() {
  const router = useRouter();
  const [scenario, setScenario] = useState<Scenario>(() =>
    typeof document === "undefined" ? "normal" : parseScenario(document.cookie.match(new RegExp(`${SCENARIO_COOKIE}=([^;]*)`))?.[1]),
  );
  const choose = (value: Scenario) => {
    document.cookie = `${SCENARIO_COOKIE}=${value}; Path=/; SameSite=Lax`;
    setScenario(value);
  };
  const [family, setFamily] = useState<FamilyName>();
  const [familyFailed, setFamilyFailed] = useState(false);
  const chooseFamily = async (name: FamilyName) => {
    const response = await fetch("/fake/v1/dev/family", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ family: name }) });
    setFamilyFailed(!response.ok);
    if (response.ok) setFamily(name);
  };
  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 20, padding: "calc(24px + env(safe-area-inset-top)) 24px 48px" }}>
      <Headline>Datos de prueba</Headline>
      <Subtitle>
        La app usa datos inventados. Cuenta de ejemplo: carla.molina@example.com, sin contraseña.
      </Subtitle>
      <span id="escenario" style={{ fontWeight: 600 }}>Cómo responde</span>
      <OptionGroup labelledBy="escenario" options={SCENARIOS.map((v) => ({ value: v, label: LABELS[v] }))} value={scenario} onChange={choose} />
      <span id="familia" style={{ fontWeight: 600 }}>Qué familia tiene la cuenta con la que has entrado</span>
      <OptionGroup labelledBy="familia" options={FAMILIES.map((v) => ({ value: v, label: FAMILY_LABELS[v] }))} value={family} onChange={(v) => void chooseFamily(v)} />
      {familyFailed && <Notice>Entra antes con una cuenta.</Notice>}
      <ButtonLink href="/inicio">Ir al inicio</ButtonLink>
      <Button kind="quiet" onClick={() => void access.signOut().finally(() => router.push("/"))}>Cerrar sesión</Button>
    </main>
  );
}
