"use client";
import { useState } from "react";
import { BrandPanel } from "../BrandPanel";
import { CheckboxRow } from "../CheckboxRow";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { StatusChip } from "../StatusChip";
import { Button } from "../ui/button";
import { euros, FEES, split } from "./data";

const DAYS = ["15 de noviembre", "31 de enero", "30 de abril"];

export function FeePage({ id }: { id: string }) {
  const fee = FEES.find((one) => one.id === id) ?? FEES[0];
  const [isClosing, setIsClosing] = useState(false);
  const [cancels, setCancels] = useState(false);
  const [isClosed, setIsClosed] = useState(!fee.active);
  const [done, setDone] = useState<string>();
  const parts = fee.parts === "Un pago" ? 1 : 3;
  return (
    <KraalPage title={fee.title} trail={[{ label: "Pagos", href: "/pagos" }, { label: "Cuotas", href: "/pagos/cuotas" }]}>
      <PageLayout
        summary={
          <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
            <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">{euros(fee.cents)}</p><p>por educando</p></div>
          </BrandPanel>
        }
        actions={
          <Section level={2} title="Quien entre después">
            <StatusChip {...(isClosed ? { kind: "note", label: "Cerrada: ya no se le pide" } : { kind: "done", label: "También la pagará" })} className="self-start" />
            {!isClosed && <Button onClick={() => setIsClosing(true)}>Cerrar la cuota</Button>}
          </Section>
        }
      >
        <DoneNotice text={done} />
        <Section level={2} title="Cobrado" note={`${Math.round((fee.paid / fee.asked) * 100)} %`}>
          <p><span className="text-heading tabular-nums">{euros(fee.paid)}</span><span className="text-ink-soft tabular-nums"> de {euros(fee.asked)}</span></p>
          <Meter value={fee.paid} max={fee.asked} tone="settled" />
        </Section>
        <Section level={2} title="Cómo se pide">
          <Facts facts={[{ label: "Para", value: fee.whom }, { label: "Educandos", value: fee.members }, { label: "Descuento por hermanos", value: fee.discount ? "Sí" : "No" }]} />
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {split(fee.cents, parts).map((cents, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2 last:pb-0"><span>{parts === 1 ? "Hasta el 15 de octubre" : `Plazo ${i + 1}, hasta el ${DAYS[i]}`}</span><span className="text-strong tabular-nums">{euros(cents)}</span></li>
            ))}
          </ul>
        </Section>
      </PageLayout>
      <ReviewDialog isOpen={isClosing} onOpenChange={setIsClosing}>
        <DecisionForm title={`Cerrar «${fee.title}»`} description="Quien entre a partir de ahora ya no la tendrá. Lo que ya está pagado no cambia." confirmLabel="Cerrar la cuota" onConfirm={() => Promise.resolve()} onDone={() => { setIsClosing(false); setIsClosed(true); setDone(cancels ? "Cuota cerrada. Lo que faltaba por pagar está anulado." : "Cuota cerrada. Lo que ya está pedido sigue en pie."); }}>
          <CheckboxRow label="Anular también los pagos sin justificante" isChecked={cancels} onChange={setCancels} />
        </DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}
