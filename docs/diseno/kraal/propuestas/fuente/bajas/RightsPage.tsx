"use client";
import Link from "next/link";
import { useState } from "react";
import { DoneNotice } from "../DoneNotice";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { AreaPicker } from "../requests/AreaPicker";
import { DecisionForm } from "../review/DecisionForm";
import { DetailLayout } from "../review/DetailLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewDialog } from "../review/ReviewDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { Section } from "../Section";
import { StatusChip } from "../StatusChip";
import { AllQuiet } from "../states/AllQuiet";
import { Toolbar } from "../Toolbar";
import { Button } from "../ui/button";
import { type Ask, CLOSED, OPEN, shortKind, titleOf } from "./data";
import { KeptList } from "./KeptList";

const row = (x: Ask): TrayItem => ({
  id: x.id, title: x.full, subtitle: [x.section, shortKind(x)].filter(Boolean).join(" · "), when: x.state ? x.steps![0]![1].split(",")[0]! : `hasta ${x.until}`,
  marks: x.state ? [x.state] : x.late ? [{ kind: "action", label: "Fuera de plazo" }] : x.left ? [{ kind: "action", label: x.left }] : [],
});

/** What families ask about leaving and deleting, by the day it has to be answered. */
export function RightsPage() {
  const [state, setState] = useState<"open" | "closed">("open");
  const [left, setLeft] = useState(OPEN);
  const [openId, setOpenId] = useState<string | undefined>("2");
  const [done, setDone] = useState<string>();
  const [asks, setAsks] = useState<"reject" | "erase">();
  const list = state === "open" ? left : CLOSED;
  const one = list.find(({ id }) => id === openId);
  const settle = (text: string) => { const rest = left.filter(({ id }) => id !== openId); setLeft(rest); setOpenId(rest[0]?.id); setDone(text); setAsks(undefined); };
  return (
    <KraalPage title="Bajas y borrado de datos" trail={[{ label: "Solicitudes", href: "/solicitudes" }]}>
      <Toolbar>
        <AreaPicker />
        <FilterSelect label="Estado" value={state} every="open" onChange={(x) => { setState(x); setDone(undefined); setOpenId(x === "open" ? left[0]?.id : CLOSED[0]!.id); }} options={[{ id: "open", label: "Por responder", count: left.length }, { id: "closed", label: "Respondidas" }]} />
      </Toolbar>
      <DoneNotice text={done} />
      {list.length === 0 ? <AllQuiet title="Todo al día" text="Cuando una familia pida la baja o que borréis sus datos, saldrá aquí." /> : (
        <ReviewTray label="Bajas y borrado de datos" openId={openId} onOpen={setOpenId} groups={[{ id: "all", items: list.map(row) }]}>
          {one && <Detail one={one} onReject={() => setAsks("reject")} onErase={() => setAsks("erase")} />}
        </ReviewTray>
      )}
      <ReasonDialog isOpen={asks === "reject"} onOpenChange={() => setAsks(undefined)} title={`Rechazar la petición de ${one?.by ?? ""}`} description={`${one?.name ?? ""} se queda como está. Rechazarla solo tiene sentido si lo habéis hablado: la familia tiene derecho a pedirlo.`} confirmLabel="Rechazar petición" isReadByFamily onConfirm={async () => settle("Petición rechazada. La familia lo lee en la app.")} />
      <ReviewDialog isOpen={asks === "erase"} onOpenChange={() => setAsks(undefined)}>
        <DecisionForm title={`Borrar los datos de ${one?.name ?? ""}`} description="Empieza mañana y no se puede deshacer. Las firmas y los pagos se guardan hasta que acabe su plazo." confirmLabel="Borrar los datos" onConfirm={() => Promise.resolve()} onDone={() => settle(`Aceptada. Los datos de ${one?.name} se empiezan a borrar mañana.`)} />
      </ReviewDialog>
    </KraalPage>
  );
}

function Detail({ one, onReject, onErase }: { one: Ask; onReject: () => void; onErase: () => void }) {
  const steps = [...(one.steps ?? []), [`La pidió ${one.by}`, `${one.sent}, 18:20`] as const];
  return (
    <DetailLayout
      header={<ReviewHeader title={titleOf(one)}>{[one.section ?? "Ya no está en el grupo desde el 30 de junio", `Lo pidió ${one.by} el ${one.sent}`].join(" · ")}</ReviewHeader>}
      state={one.state ? (
        <div className="flex flex-col gap-2"><StatusChip {...one.state} className="self-start" /><p className="wrap-anywhere">{one.answer}</p></div>
      ) : (
        <div><p className="text-label text-ink-soft">Último día para responder</p><p className="text-title tabular-nums">{one.until}</p><p className={one.late || one.left ? "text-small-strong text-attention-ink" : "text-small text-ink-soft"}>{one.late ? "Pasó hace 2 días" : one.left ?? "Quedan 27 días"}</p></div>
      )}
      actions={!one.state && (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          {one.out ? <Button variant="primary" size="lg" onClick={onErase}>Borrar los datos</Button> : <Button asChild variant="primary" size="lg"><Link href={`/censo/${one.id}/baja`} prefetch={false}>Tramitar la baja</Link></Button>}
          <Button size="lg" onClick={onReject}>Rechazar</Button>
        </div>
      )}
    >
      {one.late && <Notice tone="attention"><p>El plazo de un mes acabó el {one.until}. Responde cuanto antes: es una obligación legal del grupo.</p></Notice>}
      {!one.state && one.other && <Notice><p>{one.other} también responde por {one.name} y no lo ha pedido. Habla con la familia antes de contestar.</p></Notice>}
      {!one.state && <Section title="Qué pide"><p>{one.out ? "Que el grupo borre lo que guarda." : one.erases ? `Que ${one.name} deje el grupo y que se borre lo que no haya que guardar por obligación.` : `Que ${one.name} deje el grupo. Sus datos se guardan hasta que acabe su plazo.`}</p></Section>}
      {one.out && <KeptList erases />}
      {!one.state && !one.out && (
        <Section title="Quién responde por esta persona">
          <ul className="flex flex-col divide-y divide-line">
            {[[one.by, one.id === "2" ? "Madre" : "Madre", true], ...(one.other ? [[one.other, "Padre", false]] : [])].map(([who, what, asked]) => (
              <li key={String(who)} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0"><span><span className="text-strong">{who}</span> <span className="text-ink-soft">· {what}</span></span>{asked && <span className="text-small text-ink-soft">Lo ha pedido</span>}</li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Qué ha pasado">
        <ol className="flex flex-col divide-y divide-line">{steps.map(([what, when]) => <li key={what} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0"><span>{what}</span><span className="text-small text-ink-soft tabular-nums">{when}</span></li>)}</ol>
      </Section>
    </DetailLayout>
  );
}
