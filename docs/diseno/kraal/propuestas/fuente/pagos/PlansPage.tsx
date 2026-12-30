"use client";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { DoneNotice } from "../DoneNotice";
import { KraalPage } from "../frame/KraalPage";
import { DecisionForm } from "../review/DecisionForm";
import { DetailLayout } from "../review/DetailLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { ReviewTray } from "../review/ReviewTray";
import { StateMessage } from "../states/StateMessage";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Textarea } from "../ui/textarea";
import { euros } from "./data";

interface Line { title: string; due: string; base: number; off: number; asked: number }
const PLANS = [
  { id: "1", name: "Teo Blanco", section: "Tropa", when: "lun 2 nov", siblings: 1, lines: [{ title: "Matrícula", due: "15 nov", base: 2500, off: 0, asked: 2500 }, { title: "Cuota de ronda, 2 de 3", due: "31 ene", base: 6000, off: 600, asked: 5400 }, { title: "Cuota de ronda, 3 de 3", due: "30 abr", base: 6000, off: 600, asked: 5400 }] },
  { id: "2", name: "Olivia Ramos", section: "Manada", when: "mar 3 nov", siblings: 0, lines: [{ title: "Matrícula", due: "15 nov", base: 2500, off: 0, asked: 2500 }, { title: "Cuota de ronda, 2 de 3", due: "31 ene", base: 6000, off: 0, asked: 6000 }, { title: "Cuota de ronda, 3 de 3", due: "30 abr", base: 6000, off: 0, asked: 6000 }] },
];
const sum = (lines: readonly Line[]) => lines.reduce((all, { asked }) => all + asked, 0);

export function PlansPage() {
  const [plans, setPlans] = useState(PLANS);
  const [open, setOpen] = useState<string | undefined>("1");
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [done, setDone] = useState<string>();
  const one = plans.find(({ id }) => id === open);
  return (
    <KraalPage title="Planes de pago por confirmar" trail={[{ label: "Pagos", href: "/pagos" }]}>
      <DoneNotice text={done} />
      {!one && plans.length === 0 ? <Card><StateMessage icon={CircleCheck} title="Todo confirmado" text="Cuando entre alguien nuevo, saldrá aquí lo que le toca pagar." /></Card> : (
        <ReviewTray label="Planes por confirmar" openId={open} onOpen={setOpen} groups={[{ id: "all", items: plans.map((x) => ({ id: x.id, title: x.name, subtitle: `${x.section} · ${euros(sum(x.lines))}`, when: x.when })) }]}>
          {one && (
            <DetailLayout
              header={<ReviewHeader title={`Lo que pagará ${one.name}`}>{`${one.section} · Entró el ${one.when} · ${one.siblings ? "Tiene un hermano en el grupo" : "Sin hermanos en el grupo"}`}</ReviewHeader>}
              state={<p className="text-small text-ink-soft">La familia no ve nada hasta que lo confirmes. Los plazos que ya habían vencido no se le piden.</p>}
              actions={
                <div className="flex flex-col gap-2">
                  <Button variant="primary" size="lg" onClick={() => { const rest = plans.filter(({ id }) => id !== one.id); setPlans(rest); setOpen(rest[0]?.id); setDone(`Plan confirmado. La familia de ${one.name} ya ve sus pagos.`); }}>Confirmar el plan</Button>
                  <Button size="lg" onClick={() => setIsAdjusting(true)}>Ajustar</Button>
                </div>
              }
            >
              <div className="rounded-card border border-line">
                <Table>
                  <TableHeader><TableRow><TableHead>Pago</TableHead><TableHead className="tablet:w-24">Vence</TableHead><TableHead className="tablet:w-24 tablet:text-right">Cuota</TableHead><TableHead className="tablet:w-28 tablet:text-right">Hermanos</TableHead><TableHead className="tablet:w-24 tablet:text-right">Se pide</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {one.lines.map((line) => (
                      <TableRow key={line.title} className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] py-2 tablet:table-row tablet:py-0">
                        <TableCell className="col-span-full text-strong">{line.title}</TableCell>
                        <TableCell label="Vence">{line.due}</TableCell>
                        <TableCell label="Cuota" className="tabular-nums tablet:text-right">{euros(line.base)}</TableCell>
                        <TableCell label="Hermanos" className="text-ink-soft tabular-nums tablet:text-right">{line.off ? `−${euros(line.off)}` : "–"}</TableCell>
                        <TableCell label="Se pide" className="text-strong tabular-nums tablet:text-right">{euros(line.asked)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="flex justify-between gap-4 border-t border-line px-3 py-3 text-heading"><span>Total</span><span className="tabular-nums">{euros(sum(one.lines))}</span></p>
              </div>
            </DetailLayout>
          )}
        </ReviewTray>
      )}
      <ReviewDialog isOpen={isAdjusting} onOpenChange={setIsAdjusting}>
        {one && (
          <DecisionForm title={`Ajustar el plan de ${one.name}`} description="Con 0, ese pago no se pide. La familia verá el importe acordado, no el motivo." confirmLabel="Guardar los cambios" onConfirm={() => Promise.resolve()} onDone={() => { setIsAdjusting(false); setDone("Plan ajustado. Falta confirmarlo."); }}>
            {one.lines.map((line, i) => (
              <fieldset key={line.title} className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-x-4 gap-y-2">
                <legend className="mb-1 text-strong">{line.title}</legend>
                <Field><FieldLabel htmlFor={`a${i}`}>Se pide, en euros</FieldLabel><Input id={`a${i}`} inputMode="decimal" defaultValue={line.asked / 100} autoComplete="off" /></Field>
                <Field><FieldLabel htmlFor={`v${i}`}>Vence</FieldLabel><Input id={`v${i}`} type="date" defaultValue={["2026-11-15", "2027-01-31", "2027-04-30"][i]} /></Field>
              </fieldset>
            ))}
            <Field><FieldLabel htmlFor="why">Motivo, solo para el kraal</FieldLabel><Textarea id="why" rows={2} defaultValue="" /></Field>
          </DecisionForm>
        )}
      </ReviewDialog>
    </KraalPage>
  );
}
