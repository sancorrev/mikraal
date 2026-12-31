"use client";
import { useState } from "react";
import { RowButton, Section } from "@/components/inside/pieces";
import { Button, Icon, Notice } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import { Choose, Lines, Page } from "./pieces";
import s from "./proposal.module.css";

const file = <span aria-hidden="true" className={u.initial}><Icon name="document" size={24} /></span>;

/** 44 · The copy: what is in it, whose, and the ones there are. */
export function Copy({ state }: { state: string }) {
  const [whose, setWhose] = useState("all");
  const has = state !== "";
  return (
    <Page name="Tus datos y privacidad" title="Llévate una copia de tus datos" intro="No hace falta que el grupo lo apruebe."
      foot={<Button center kind={state === "preparando" ? "disabled" : "primary"}>{state === "preparando" ? "Preparando la copia…" : has ? "Preparar otra copia" : "Preparar la copia"}</Button>}>
      {has && (
        <section className={a.block} aria-label="Tus copias">
          {state === "preparando" && <div className={a.card} role="status"><p className={a.semibold}>Estamos preparando la copia</p><p>Puedes salir de aquí. Te avisaremos cuando esté lista.</p></div>}
          {state === "lista" && (
            <>
              <RowButton plain={false} trailing="download" lead={file} title="Descargar la copia" detail="Toda la familia · 18 MB" onClick={() => undefined} />
              <p className={s.small}>Disponible hasta el domingo 8 de noviembre a las 19:30. Guárdala en un sitio seguro: lleva datos de salud y documentos.</p>
            </>
          )}
          {state === "incompleta" && (
            <>
              <RowButton plain={false} trailing="download" lead={file} title="Descargar la copia" detail="Toda la familia · 200 MB" onClick={() => undefined} />
              <p>3 archivos no han cabido. La copia dice cuáles son, y puedes abrirlos en la app.</p>
            </>
          )}
          {state === "caducada" && <div className={a.card}><p className={a.semibold}>La copia del 2 de noviembre ya no está</p><p>Las copias duran 72 horas, para que tus datos no se queden guardados de más. Prepara otra cuando quieras.</p></div>}
          {state === "error" && <Notice>No hemos podido preparar la copia. Inténtalo otra vez.</Notice>}
        </section>
      )}
      {state !== "preparando" && (
        <Section title="¿De quién?">
          <Choose label="De quién" value={whose} onChange={setWhose} options={[{ value: "all", title: "Toda la familia", help: "Nora, Mario y tu cuenta" }, { value: "nora", title: "Solo Nora" }, { value: "mario", title: "Solo Mario" }]} />
        </Section>
      )}
      <Section title="Qué lleva">
        <Lines lines={[
          { icon: "document", text: "Un PDF para leer, los mismos datos en un archivo para otros programas, y los documentos que entregaste." },
          { icon: "eye", text: "Lo que tú puedes ver hoy en la app, también la ficha de salud." },
          { icon: "lock", text: "Solo la puedes descargar tú. Los datos de contacto de los demás tutores no están." },
        ]} />
      </Section>
    </Page>
  );
}
