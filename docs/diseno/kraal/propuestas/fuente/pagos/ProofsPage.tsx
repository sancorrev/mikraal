"use client";
import { Copy } from "lucide-react";
import { useState } from "react";
import { DoneNotice } from "../DoneNotice";
import { KraalPage } from "../frame/KraalPage";
import { DetailLayout } from "../review/DetailLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { ReviewTray } from "../review/ReviewTray";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { StateMessage } from "../states/StateMessage";
import { CircleCheck } from "lucide-react";
import { euros, PAYMENTS } from "./data";
import { Paper } from "./Paper";

const SENT: Readonly<Record<string, [string, string]>> = { "1": ["mar 3 nov", "Carla Molina"], "2": ["mié 4 nov", "Pablo Marín"], "3": ["mié 4 nov", "Elisa Costa"] };

export function ProofsPage() {
  const [left, setLeft] = useState(PAYMENTS.filter(({ state }) => state === "in-review"));
  const [open, setOpen] = useState<string | undefined>("1");
  const [done, setDone] = useState<string>();
  const [isRejecting, setIsRejecting] = useState(false);
  const one = left.find(({ id }) => id === open);
  const settle = (text: string) => { const rest = left.filter(({ id }) => id !== open); setLeft(rest); setOpen(rest[0]?.id); setDone(text); };
  return (
    <KraalPage title="Justificantes por revisar" trail={[{ label: "Pagos", href: "/pagos" }]}>
      <DoneNotice text={done} />
      {left.length === 0 ? (
        <Card><StateMessage icon={CircleCheck} title="Todo revisado" text="Cuando una familia envíe un justificante, saldrá aquí." /></Card>
      ) : (
        <ReviewTray label="Justificantes por revisar" openId={open} onOpen={setOpen} groups={[{ id: "all", items: left.map((x) => ({ id: x.id, title: x.name, subtitle: `${x.title}${x.part ? `, ${x.part}` : ""} · ${euros(x.cents)}`, when: SENT[x.id]![0] })) }]}>
          {one && (
            <DetailLayout
              header={<ReviewHeader title={`${one.name}: ${one.title}${one.part ? `, plazo ${one.part}` : ""}`}>{`${one.section} · Lo envió ${SENT[one.id]![1]} el ${SENT[one.id]![0]}`}</ReviewHeader>}
              state={
                <div className="flex flex-col gap-3">
                  <h3 className="text-strong">Búscalo en el banco</h3>
                  <p className="text-small text-ink-soft">El justificante solo no basta: comprueba que el dinero ha llegado.</p>
                  <dl className="flex flex-col gap-3">
                    <div><dt className="text-label text-ink-soft">Importe</dt><dd className="text-title tabular-nums">{euros(one.cents)}</dd></div>
                    <div>
                      <dt className="text-label text-ink-soft">Referencia</dt>
                      <dd className="flex items-center justify-between gap-1 text-strong tabular-nums">{one.reference}
                        <Button variant="ghost" size="icon-sm" aria-label="Copiar la referencia"><Copy aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button></dd>
                    </div>
                  </dl>
                </div>
              }
              actions={
                <div className="flex flex-col gap-2 border-t border-line pt-4">
                  <Button variant="primary" size="lg" onClick={() => settle(`Pagado. El recibo 2026-0043 ya está en la app de la familia de ${one.name}.`)}>Marcar pagado</Button>
                  <Button size="lg" onClick={() => setIsRejecting(true)}>Pedir otro justificante</Button>
                </div>
              }
            >
              <Paper name="justificante-banco.pdf" cents={euros(one.cents)} reference={one.reference} />
            </DetailLayout>
          )}
        </ReviewTray>
      )}
      <ReasonDialog isOpen={isRejecting} onOpenChange={setIsRejecting} title={`Pedir otro justificante a la familia de ${one?.name ?? ""}`} description="El pago vuelve a estar pendiente, con la misma referencia. Si el dinero ya ha llegado, no hace falta: márcalo pagado." confirmLabel="Pedir otro" isReadByFamily maxLength={500} onConfirm={async () => settle("Pedido otro justificante. La familia ya lo tiene en la app.")} />
    </KraalPage>
  );
}
