"use client";
import { Ban, Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BrandPanel } from "../BrandPanel";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { KraalPage } from "../frame/KraalPage";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { StatusChip } from "../StatusChip";
import { Button } from "../ui/button";
import { euros, PAYMENTS, STATES, type State } from "./data";

const HISTORY: Readonly<Partial<Record<State, readonly [string, string][]>>> = {
  overdue: [["Se pidió el pago", "mié 14 oct, 19:20"]],
  refund: [["Se pidió el pago", "lun 5 oct, 18:02"], ["La familia envió el justificante", "mié 7 oct, 21:40"], ["El kraal lo marcó pagado", "jue 8 oct, 10:15"], ["Se canceló la actividad", "mar 20 oct, 12:30"]],
  paid: [["Se pidió el pago", "lun 5 oct, 18:02"], ["La familia envió el justificante", "sáb 10 oct, 11:05"], ["El kraal lo marcó pagado", "lun 12 oct, 20:31"]],
};

export function PaymentPage({ id }: { id: string }) {
  const one = PAYMENTS.find((x) => x.id === id) ?? PAYMENTS[3]!;
  const [asks, setAsks] = useState<"cancel" | "not-refunded">();
  const [done, setDone] = useState<string>();
  const { state } = one;
  const isPaid = state === "paid" || state === "refund";
  const steps = HISTORY[state] ?? HISTORY.overdue!.slice(0, 1);
  return (
    <KraalPage title={one.title} trail={[{ label: "Pagos", href: "/pagos" }]}>
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">{euros(one.cents)}</p><p>{isPaid ? "Pagado el 8 oct" : `Vence el ${one.due}`}</p></div>
            </BrandPanel>
            <Section level={2} title="El pago">
              <StatusChip {...STATES[state]} className="self-start" />
              <Facts size="lines" facts={[
                { label: "Educando", value: <Link href="/censo" className="underline underline-offset-2 max-tablet:inline-flex max-tablet:min-h-control max-tablet:items-center">{one.name}</Link> }, { label: "Sección", value: one.section },
                ...(one.part ? [{ label: "Plazo", value: one.part }] : []), { label: "Referencia", value: <span className="tabular-nums">{one.reference}</span> },
                ...(isPaid ? [{ label: "Recibo", value: "2026-0019" }] : []),
              ]} />
              {isPaid && <div className="-mx-4 -mb-4 flex border-t border-line *:flex-1 *:rounded-none"><Button variant="ghost" size="sm" className="compact:min-h-button"><Download aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Descargar el recibo</Button></div>}
            </Section>
          </>
        }
        actions={!isPaid && <Button variant="ghost" className="self-center text-ink-soft hover:text-ink" onClick={() => setAsks("cancel")}><Ban aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Dejar de pedirlo</Button>}
      >
        <DoneNotice text={done} />
        {state === "refund" && !done && (
          <Notice tone="attention" action={<div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setDone("Anotado: 12 € devueltos a la familia de Unai Soto.")}>Ya está devuelto</Button><Button size="sm" onClick={() => setAsks("not-refunded")}>No se devuelve</Button></div>}>
            <p>Estaba pagado y la actividad se canceló. mikraal no mueve dinero: haz la transferencia desde el banco y anótalo aquí.</p>
          </Notice>
        )}
        {isPaid && (
          <Section level={2} title="Justificante" note="Aceptado">
            <div className="flex flex-wrap items-center justify-between gap-3"><p>justificante-banco.pdf <span className="text-ink-soft">· Lo envió Leire Soto el mié 7 oct</span></p><Button size="sm">Abrir</Button></div>
          </Section>
        )}
        <Section level={2} title="Qué ha pasado">
          <ol className="flex flex-col divide-y divide-line">
            {[...steps].reverse().map(([what, when]) => <li key={what} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0"><span>{what}</span><span className="text-small text-ink-soft tabular-nums">{when}</span></li>)}
          </ol>
        </Section>
      </PageLayout>
      <ReviewDialog isOpen={asks !== undefined} onOpenChange={() => setAsks(undefined)}>
        {asks === "cancel" ? (
          <DecisionForm title={`Dejar de pedir ${euros(one.cents)} a la familia de ${one.name}`} description="El pago desaparece de su app y queda anulado aquí. Si es de una actividad, la inscripción sigue adelante como pagada." confirmLabel="Dejar de pedirlo" backLabel="Volver" onConfirm={() => Promise.resolve()} onDone={() => { setAsks(undefined); setDone("Pago anulado. La familia ya no lo ve."); }} />
        ) : (
          <DecisionForm title="No devolver 12 €" description="Queda anotado que el grupo se queda el dinero. El pago y su recibo no cambian. No se podrá cambiar después." confirmLabel="Anotar que no se devuelve" onConfirm={() => Promise.resolve()} onDone={() => { setAsks(undefined); setDone("Anotado: no se devuelve."); }} />
        )}
      </ReviewDialog>
    </KraalPage>
  );
}
