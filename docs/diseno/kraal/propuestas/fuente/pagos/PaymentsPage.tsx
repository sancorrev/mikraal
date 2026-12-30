"use client";
import { HandCoins, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DataTable, type Column } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { SearchField } from "../SearchField";
import { Section } from "../Section";
import { StatusChip } from "../StatusChip";
import { StateMessage } from "../states/StateMessage";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { AskForm } from "./AskForm";
import { euros, FEES, HOLDER, IBAN, PAYMENTS, STATES, type Payment } from "./data";
import { Strip } from "./Strip";

const columns: Column<Payment>[] = [
  { id: "member", header: "Educando", width: 12, cell: (one) => <span className="flex items-center gap-3 compact:gap-2"><Avatar name={one.name} /><span className="text-strong">{one.name}</span></span> },
  { id: "title", header: "Concepto", width: 13, cell: (one) => <>{one.title}{one.part && <span className="text-ink-soft"> · {one.part}</span>}</> },
  { id: "reference", header: "Referencia", width: 10, cell: (one) => <span className="whitespace-nowrap text-small text-ink-soft tabular-nums">{one.reference}</span> },
  { id: "due", header: "Vence", width: 5, cell: (one) => one.due },
  { id: "cents", header: "Importe", width: 5, cell: (one) => <span className="text-strong tabular-nums">{euros(one.cents)}</span> },
  { id: "state", header: "Estado", width: 11, cell: (one) => <StatusChip {...STATES[one.state]} /> },
];
const WHICH = [
  { id: "all", label: "Todos" }, { id: "in-review", label: "Por revisar" }, { id: "overdue", label: "Fuera de plazo" }, { id: "pending", label: "Pendientes" },
  { id: "rejected", label: "Falta justificante" }, { id: "paid", label: "Pagados" }, { id: "refund", label: "Por devolver" }, { id: "cancelled", label: "Anulados" },
] as const;

export function PaymentsPage({ hasAccount = true }: { hasAccount?: boolean }) {
  const [which, setWhich] = useState<(typeof WHICH)[number]["id"]>("all");
  const [written, setWritten] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [done, setDone] = useState<string>();
  const find = written.toLowerCase().replace(/-/g, "");
  const rows = hasAccount ? PAYMENTS.filter((one) => (which === "all" || one.state === which) && `${one.name} ${one.title} ${one.reference.replace(/-/g, "")}`.toLowerCase().includes(find)) : [];
  return (
    <KraalPage title="Pagos" action={hasAccount ? { label: "Pedir un pago", icon: HandCoins, onSelect: () => setIsAsking(true) } : undefined}>
      <PageLayout actions={hasAccount && <Aside />}>
        {!hasAccount && (
          <Notice tone="attention" action={<Button asChild size="sm"><Link href="/pagos/cuenta">Añadir la cuenta</Link></Button>}>
            <p>Falta la cuenta del grupo. Sin ella no puedes pedir pagos, y las familias no saben adónde transferir.</p>
          </Notice>
        )}
        <DoneNotice text={done} />
        {hasAccount && (
          <>
            <Strip
              figures={[
                { label: "Justificantes", value: "3", note: "Por revisar", href: "/pagos/justificantes", asks: true },
                { label: "Planes de pago", value: "2", note: "Por confirmar", href: "/pagos/planes", asks: true },
                { label: "Devoluciones", value: "1", note: "Por anotar", href: "/pagos/6", asks: true },
                { label: "Por cobrar", value: "6.498 €", note: "118 pagos" },
                { label: "Fuera de plazo", value: "486 €", note: "9 pagos" },
              ]}
            />
            <Toolbar>
              <SearchField label="Buscar nombre o referencia" value={written} onChange={setWritten} className="compact:w-[19rem]" />
              <FilterSelect label="Estado" options={WHICH} value={which} every="all" onChange={setWhich} />
            </Toolbar>
          </>
        )}
        <DataTable
          label="Pagos"
          rows={rows}
          columns={columns}
          rowId={({ id }) => id}
          rowName={({ name }) => name}
          rowHref={({ id, state }) => (state === "in-review" ? "/pagos/justificantes" : `/pagos/${id}`)}
          inBrief={(one) => ({ lead: <Avatar name={one.name} />, aside: euros(one.cents), details: [{ text: one.part ? `${one.title} · ${one.part}` : one.title }], statuses: [one.state === "pending" ? { ...STATES.pending, label: `Vence el ${one.due}` } : STATES[one.state]] })}
          footer={`${rows.length} ${rows.length === 1 ? "pago" : "pagos"}`}
          empty={<Card>{hasAccount ? <StateMessage icon={Search} title="Ningún pago con eso" text="Prueba con otro nombre u otro estado." /> : <StateMessage icon={HandCoins} title="Aún no hay pagos" text="Cuando la cuenta esté puesta, crea la cuota de la ronda o pide un pago a una familia." />}</Card>}
        />
      </PageLayout>
      <ReviewDialog isOpen={isAsking} onOpenChange={setIsAsking}>
        <AskForm onDone={(text) => { setIsAsking(false); setDone(text); }} />
      </ReviewDialog>
    </KraalPage>
  );
}

/** What is set up once: it goes apart, so that every day starts with what waits. */
function Aside() {
  return (
    <>
      <Section level={2} title="Cuotas">
        <ul className="flex flex-col gap-4 compact:gap-3">
          {FEES.filter(({ active }) => active).map(({ id, title, asked, paid }) => (
            <li key={id} className="flex flex-col gap-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span>{title}</span><span className="text-small text-ink-soft tabular-nums">{Math.round((paid / asked) * 100)} %</span></span>
              <Meter value={paid} max={asked} tone="settled" />
              <span className="text-small text-ink-soft tabular-nums">Cobrado {euros(paid)} de {euros(asked)}</span>
            </li>
          ))}
        </ul>
        <Foot links={[["Ver las cuotas", "/pagos/cuotas"], ["Nueva cuota", "/pagos/cuotas/nueva"]]} />
      </Section>
      <Section level={2} title="Cuenta del grupo">
        <Facts size="lines" facts={[{ label: "Titular", value: HOLDER }, { label: "IBAN", value: <span className="tabular-nums">{IBAN}</span> }, { label: "Hermanos", value: "10 % con dos, 20 % con tres o más" }]} />
        <Foot links={[["Cuenta y descuento", "/pagos/cuenta"]]} />
      </Section>
    </>
  );
}

export function Foot({ links }: { links: readonly (readonly [string, string])[] }) {
  return (
    <div className="-mx-4 -mb-4 flex divide-x divide-line border-t border-line *:flex-1 *:rounded-none">
      {links.map(([label, href]) => <Button key={href} asChild variant="ghost" size="sm" className="compact:min-h-button"><Link href={href}>{label}</Link></Button>)}
    </div>
  );
}
