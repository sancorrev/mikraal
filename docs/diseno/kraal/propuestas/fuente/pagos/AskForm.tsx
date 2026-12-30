"use client";
import { useState } from "react";
import { DecisionForm } from "../review/DecisionForm";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { Select } from "../ui/select";
import { PAYMENTS } from "./data";

export function AskForm({ onDone }: { onDone: (text: string) => void }) {
  const [who, setWho] = useState("Hugo Marín");
  return (
    <DecisionForm title="Pedir un pago a una familia" description="Lo verá al momento quien puede pagar lo de esa persona, con la cuenta y su concepto. Si es para muchos, crea una cuota." confirmLabel="Pedir el pago" onConfirm={() => Promise.resolve()} onDone={() => onDone(`Pago pedido a la familia de ${who}. Ya lo tiene en la app.`)}>
      <Field><FieldLabel htmlFor="who">Educando</FieldLabel>
        <Select id="who" value={who} onChange={(e) => setWho(e.target.value)}>{[...new Set(PAYMENTS.map((one) => `${one.name}`))].map((name) => <option key={name}>{name}</option>)}</Select></Field>
      <Field><FieldLabel htmlFor="what">Concepto</FieldLabel><Input id="what" defaultValue="Fular nuevo" autoComplete="off" /></Field>
      <div className="grid gap-4 tablet:grid-cols-2">
        <Field><FieldLabel htmlFor="cents">Importe, en euros</FieldLabel><Input id="cents" inputMode="decimal" defaultValue="9" autoComplete="off" /></Field>
        <Field><FieldLabel htmlFor="due">Fecha límite</FieldLabel><Input id="due" type="date" defaultValue="2026-11-20" /></Field>
      </div>
      <p className="text-small text-ink-soft">No pongas nombres ni datos de salud en el concepto: sale en la transferencia de la familia.</p>
    </DecisionForm>
  );
}
