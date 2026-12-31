"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FormPanel } from "../FormPanel";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ShortField } from "../ShortField";
import { Button } from "../ui/button";
import { KeptList } from "./KeptList";

const CLOSES: readonly [string, string][] = [["2 pagos", "Dejan de pedirse"], ["1 inscripción", "A una actividad posterior al último día"], ["1 cambio por revisar", "Se cierra sin responder"], ["4 personas de Tropa", "Dejan de ver la ficha, la salud y los documentos"]];

/** Handling a withdrawal: from the record, or from what the family asked. What it closes changes with the last day. */
export function WithdrawPage() {
  const direct = useSearchParams().has("directa");
  const [day, setDay] = useState("2026-11-15");
  const [isAsking, setIsAsking] = useState(false);
  const [done, setDone] = useState<string>();
  const label = direct ? "Dar de baja a Lucía" : "Dar de baja y borrar los datos";
  return (
    <KraalPage title="Dar de baja a Lucía Herrero" trail={[{ label: "Censo", href: "/censo" }, { label: "Lucía Herrero", href: "/censo/0193f1a0-0000-7000-8000-0000000d0060" }]}>
      <PageLayout
        summary={<Section level={2} title={direct ? "Sin petición de la familia" : "Lo que pide la familia"}><p>{direct ? "Si la familia todavía no lo sabe, habla antes con ella. mikraal le avisa cuando la baja se hace efectiva." : "Baja y borrado de datos. Lo pidió Ana Campos el vie 9 oct."}</p>{!direct && <p className="text-small text-ink-soft">Los datos se empiezan a borrar un día después del último día.</p>}</Section>}
        actions={!done && <><Button variant="primary" size="lg" onClick={() => setIsAsking(true)}>{label}</Button><p className="text-small text-ink-soft">Hasta el último día no cambia nada para Lucía.</p></>}
      >
        <DoneNotice text={done} />
        {done ? <Section level={2} title="La baja"><Facts facts={[{ label: "Último día en el grupo", value: "domingo 15 de noviembre" }, ...(direct ? [] : [{ label: "Se empiezan a borrar los datos", value: "lunes 16 de noviembre" }])]} /></Section> : <><FormPanel>
          <div className="max-w-xs"><ShortField field="lastDay" type="date" label="Último día en el grupo" help="Incluido. Puede ser hoy o más adelante, hasta el 31 de agosto." value={day} isRequired missing={undefined} onChange={setDay} /></div>
        </FormPanel>
        <Section level={2} title="Qué se cierra">
          <ul className="flex flex-col divide-y divide-line">{CLOSES.map(([n, what]) => <li key={n} className="grid gap-x-4 py-2 first:pt-0 last:pb-0 @min-[40rem]:grid-cols-[12rem_minmax(0,1fr)]"><span className="text-strong tabular-nums">{n}</span><span className="text-ink-soft">{what}</span></li>)}</ul>
        </Section>
        </>}
        <KeptList level={2} erases={!direct} />
        {direct && !done && <Notice><p>La familia podrá pedir después que se borren los datos.</p></Notice>}
      </PageLayout>
      <ReviewDialog isOpen={isAsking} onOpenChange={setIsAsking}>
        <DecisionForm title={label} description={direct ? "Su último día será el domingo 15 de noviembre. Para volver, tendrá que inscribirse otra vez." : "Su último día será el domingo 15 de noviembre. Desde el lunes 16 se borran la ficha, los documentos, la salud y las actividades, y no se pueden recuperar."} confirmLabel={direct ? "Dar de baja" : "Dar de baja y borrar"} onConfirm={() => Promise.resolve()} onDone={() => { setIsAsking(false); setDone("Baja tramitada. Su último día es el domingo 15 de noviembre. La familia ya lo ve en la app."); }} />
      </ReviewDialog>
    </KraalPage>
  );
}
