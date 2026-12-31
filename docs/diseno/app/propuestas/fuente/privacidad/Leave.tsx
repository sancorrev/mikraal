"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bar } from "@/components/inside/activities/pieces";
import { Initial, Row, Section, Title, WithBar } from "@/components/inside/pieces";
import { SentPage } from "@/components/inside/SentPage";
import { Button, ButtonLink, SquareLink } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import f from "@/app/(inside)/familia/family.module.css";
import { Choose, HERE, Lines } from "./pieces";
import s from "./proposal.module.css";

/** 46 · One person at a time. Whoever cannot ask is told who can. */
export function LeaveWho() {
  return (
    <WithBar>
      <div className={[u.margin, f.page].join(" ")}>
        <SquareLink href={HERE} label="Volver" />
        <Title as="h1" size={44}>¿Quién se da de baja?</Title>
        <ul className={u.rows}><li><Row href={`${HERE}/irse`} lead={<Initial>N</Initial>} title="Nora" detail="Tropa" /></li></ul>
        <div className={a.person}><Initial>M</Initial><p className={a.text}><span className={a.title}>Mario</span><span className={a.detail}>Solo lo puede pedir Javier, que es quien firma por Mario</span></p></div>
      </div>
    </WithBar>
  );
}

/** 46 · The two things that can be asked for, side by side, and what each one means before sending it. */
export function Leave({ out }: { out: boolean }) {
  const [kind, setKind] = useState<"withdrawal" | "erasure" | undefined>(out ? "erasure" : undefined);
  const erases = kind === "erasure";
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={HERE} name="Nora" />
        <Title as="h1" size={44}>{out ? "Pedir que borren los datos de Nora" : "¿Qué quieres pedir?"}</Title>
        {out ? <p>Nora ya no está en el grupo desde el 30 de junio.</p> : (
          <Choose label="Qué quieres pedir" value={kind} onChange={setKind} options={[
            { value: "withdrawal", title: "Darse de baja", help: "Nora deja el grupo. Sus datos se guardan 5 rondas, por si vuelve o hacen falta." },
            { value: "erasure", title: "Darse de baja y borrar los datos", help: "Nora deja el grupo y se borra todo lo que no haya que guardar por obligación." },
          ]} />
        )}
        {kind && (
          <Section title="Qué pasa después">
            <Lines lines={[
              { icon: "clock", text: "El grupo tiene hasta el 5 de diciembre para responder. Mientras tanto no cambia nada, y puedes retirar la petición." },
              ...(out ? [] : [{ icon: "calendar", text: "El grupo pone el último día. Después, su sección deja de ver la ficha." } as const, { icon: "people", text: "Javier también verá la petición en la app." } as const]),
              ...(erases ? [{ icon: "ban", text: "La ficha, los documentos y la salud se borran un día después y no se pueden recuperar." } as const, { icon: "lock", text: "Las firmas se guardan 5 rondas y los pagos 6 años, sin que nadie los vea en la app." } as const] : []),
            ]} />
          </Section>
        )}
        {erases && <ButtonLink href={`${HERE}/copia`} kind="quiet" trailing="download">Llévate antes una copia</ButtonLink>}
      </div>
      <div className={a.foot}>
        <Button center kind={kind ? "primary" : "disabled"}>{!kind ? "Elige qué quieres pedir" : out ? "Pedir que los borren" : erases ? "Pedir la baja y el borrado" : "Pedir la baja de Nora"}</Button>
        <p className={s.small} style={{ textAlign: "center" }}>Se envía al grupo Brezo 214</p>
      </div>
    </main>
  );
}

export function LeaveSent() {
  const router = useRouter();
  return <SentPage who="Nora" title="Petición enviada" help="Todavía no ha cambiado nada: Nora sigue en el grupo." points={[{ icon: "clock", text: "El grupo tiene hasta el 5 de diciembre para responder." }, { icon: "bell", text: "Te avisaremos cuando conteste." }, { icon: "again", text: "Mientras no conteste, puedes retirarla." }]} button="Volver a tus datos" onButton={() => router.push(`${HERE}/con-peticion`)} />;
}
