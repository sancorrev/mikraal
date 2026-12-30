"use client";
import { Plus } from "lucide-react";
import { DataTable, type Column } from "../DataTable";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { StatusChip, type Status } from "../StatusChip";
import { euros, FEES, type Fee } from "./data";

const stateOf = ({ active }: Fee): Status => (active ? { kind: "done", label: "Se pide a quien entra" } : { kind: "note", label: "Cerrada" });

const columns: Column<Fee>[] = [
  { id: "title", header: "Cuota", width: 12, cell: (one) => <span className="text-strong">{one.title}</span> },
  { id: "cents", header: "Importe", width: 9, cell: (one) => <>{euros(one.cents)}<span className="text-ink-soft"> · {one.parts}</span></> },
  { id: "whom", header: "Para", width: 11, cell: (one) => one.whom },
  { id: "members", header: "Educandos", width: 6, cell: (one) => one.members },
  { id: "paid", header: "Cobrado", width: 13, cell: (one) => <span className="flex max-w-60 flex-col gap-1 py-1"><span className="tabular-nums">{euros(one.paid)}<span className="text-ink-soft"> de {euros(one.asked)}</span></span><Meter value={one.paid} max={one.asked} tone="settled" /></span> },
  { id: "state", header: "Estado", width: 11, cell: (one) => <StatusChip {...stateOf(one)} /> },
];

export function FeesPage() {
  return (
    <KraalPage title="Cuotas" trail={[{ label: "Pagos", href: "/pagos" }]} action={{ label: "Nueva cuota", icon: Plus, href: "/pagos/cuotas/nueva" }}>
      <DataTable label="Cuotas" rows={FEES} columns={columns} rowId={({ id }) => id} rowName={({ title }) => title} rowHref={({ id }) => `/pagos/cuotas/${id}`}
        inBrief={(one) => ({ aside: euros(one.cents), details: [{ text: `${one.whom} · ${one.parts}` }, { text: `Cobrado ${euros(one.paid)} de ${euros(one.asked)}` }], statuses: [stateOf(one)] })}
        footer="3 cuotas" />
    </KraalPage>
  );
}
