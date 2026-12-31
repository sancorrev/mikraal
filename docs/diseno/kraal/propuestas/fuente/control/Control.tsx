"use client";

import { Download, Plus, Undo2 } from "lucide-react";
import { useState } from "react";
import { BrandPanel } from "../BrandPanel";
import { ChoiceField, SelectField } from "../ChoiceField";
import { DataTable } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { MoneyStrip } from "../payments/MoneyStrip";
import { PanelLinks } from "../payments/PanelLinks";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { SearchField } from "../SearchField";
import { Section } from "../Section";
import { ShortField } from "../ShortField";
import { StatusChip, StatusText, type Status } from "../StatusChip";
import { Toolbar } from "../Toolbar";
import { Button } from "../ui/button";

const PAY = { label: "Pagos", href: "/pagos" };
const CONTROL = { label: "Quién ha pagado", href: "/propuesta/control" };
const none = () => {};
const never = async () => undefined;
const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, useGrouping: true })} €`;

const paid: Status = { kind: "done", label: "Pagado" };
const cash: Status = { kind: "done", label: "Pagado", detail: "en mano" };
const pending: Status = { kind: "neutral", label: "Pendiente" };
const late: Status = { kind: "action", label: "Fuera de plazo" };
const review: Status = { kind: "action", label: "Por revisar" };
const off = undefined;
const PART = 65;

const PEOPLE: { id: string; name: string; section: string; left?: string; parts: (Status | undefined)[] }[] = [
  { id: "a", name: "Lucía Herrero Campos", section: "Tropa", parts: [paid, paid, paid] },
  { id: "b", name: "Mario Herrero Campos", section: "Manada", parts: [review, pending, pending] },
  { id: "c", name: "Vera Molina Soto", section: "Castores", parts: [late, pending, pending] },
  { id: "d", name: "Hugo Navarro Gil", section: "Manada", parts: [cash, pending, pending] },
  { id: "e", name: "Irene Ortega Pardo", section: "Tropa", parts: [paid, paid, pending] },
  { id: "f", name: "Aitor Ruiz Vega", section: "Esculta", parts: [late, pending, pending] },
  { id: "g", name: "Leo Santos Prieto", section: "Tropa", parts: [paid, pending, pending] },
  { id: "h", name: "Nora Vidal Crespo", section: "Tropa", left: "Baja el 20 oct", parts: [paid, off, off] },
];
type Person = (typeof PEOPLE)[number];
const owes = ({ parts }: Person) => parts.filter((s) => s && s.kind !== "done").length * PART;
const DAYS = ["31 oct", "31 ene", "30 abr"];
const inOf = PEOPLE.reduce((n, p) => n + p.parts.filter((s) => s?.kind === "done").length * PART, 0);
const askedOf = PEOPLE.reduce((n, p) => n + p.parts.filter(Boolean).length * PART, 0);
const now = (p: Person): Status => p.parts.find((s) => s === late) ?? p.parts.find((s) => s === review) ?? p.parts.find((s) => s === pending) ?? paid;

export function ControlPage({ chosen = [], isMarking = false, done }: { chosen?: string[]; isMarking?: boolean; done?: string }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(chosen));
  const [isOpen, setIsOpen] = useState(isMarking);
  return (
    <KraalPage title="Quién ha pagado" trail={[PAY]}>
      <div className="flex flex-col gap-5 desktop:gap-4">
        <DoneNotice text={done} />
        <Section level={2} title="Cuota de ronda" note={`${Math.round((inOf / askedOf) * 100)} %`}>
          <p><span className="text-heading tabular-nums">{eur(inOf)}</span> <span className="text-ink-soft tabular-nums">de {eur(askedOf)}</span></p>
          <Meter value={inOf} max={askedOf} tone="settled" />
        </Section>
        <Toolbar>
          <SearchField label="Buscar por nombre" value="" onChange={none} className="compact:w-[15rem]" />
          <FilterSelect label="Qué" options={[{ id: "f", label: "Cuota de ronda" }, { id: "c", label: "Campamento de verano" }, { id: "p", label: "Uniforme y polar" }, { id: "t", label: "Todo" }]} value="f" onChange={none} />
          <FilterSelect label="Sección" options={[{ id: "all", label: "Todas" }, { id: "t", label: "Tropa" }]} value="all" every="all" onChange={none} />
          <FilterSelect label="Cómo va" options={[{ id: "all", label: "Todos" }, { id: "l", label: "Fuera de plazo" }, { id: "p", label: "Pendiente" }, { id: "d", label: "Todo pagado" }]} value="all" every="all" onChange={none} />
          <Button size="sm" variant="ghost"><Download aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Descargar para Excel</Button>
        </Toolbar>
        <DataTable
          label="Quién ha pagado la cuota de ronda" rows={PEOPLE} rowId={(p) => p.id} rowName={(p) => p.name} rowHref={() => "/propuesta/persona"}
          footer={`${PEOPLE.length} personas, una de baja`}
          selection={{ selected, onChange: setSelected, countLabel: (n) => (n === 1 ? "1 persona seleccionada" : `${n} personas seleccionadas`), actions: (ids, main) => <Button size="sm" variant={main} aria-disabled={!ids.length} onClick={() => ids.length && setIsOpen(true)}>Marcar como pagado</Button> }}
          columns={[
            { id: "n", header: "Persona", width: 13, cell: (p) => <><span className="block text-strong">{p.name}</span>{p.left && <span className="block text-small text-ink-soft">{p.left}</span>}</> },
            { id: "s", header: "Sección", width: 6, cell: (p) => p.section },
            ...DAYS.map((d, i) => ({ id: d, header: `Plazo ${i + 1}, ${d}`, width: 9.5, cell: (p: Person) => (p.parts[i] ? <StatusChip {...p.parts[i]!} /> : <span className="text-small text-ink-soft">No se le pide</span>) })),
            { id: "o", header: "Le queda", width: 5.5, cell: (p) => <span className="tabular-nums">{eur(owes(p))}</span> },
          ]}
          inBrief={(p) => ({
            aside: p.section,
            details: [{ text: `${p.parts.filter((s) => s?.kind === "done").length} de ${p.parts.filter(Boolean).length} plazos pagados` }, { text: owes(p) ? `Le quedan ${eur(owes(p))}` : p.left ?? "No le queda nada" }],
            statuses: [now(p)],
          })}
        />
      </div>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}><MarkPaid /></ReviewDialog>
    </KraalPage>
  );
}

function MarkPaid() {
  const [how, setHow] = useState<"transfer" | "cash" | "other">("cash");
  return (
    <DecisionForm title="Marcar como pagado" description="Vera Molina y Aitor Ruiz, Cuota de ronda." confirmLabel="Marcar 130 € como pagados" onConfirm={never} onDone={none}>
      <div className="flex flex-col gap-4">
        <SelectField label="Qué han pagado" options={[{ id: "1", label: "Plazo 1, 65 € cada persona" }, { id: "all", label: "Todo lo que les queda, 195 € cada persona" }]} value="1" onChange={none} />
        <ChoiceField label="Cómo" options={[{ id: "transfer", label: "Transferencia" }, { id: "cash", label: "En mano" }, { id: "other", label: "De otra forma" }]} value={how} onChange={setHow} />
        <ShortField field="d" type="date" label="Cuándo se recibió" value="2026-11-04" missing={undefined} onChange={none} />
        <ShortField field="n" label="Nota para tesorería (opcional)" value="" missing={undefined} onChange={none} />
        <p className="text-small text-ink-soft">Las familias lo verán pagado y tendrán su recibo. Si te equivocas, puedes deshacerlo.</p>
      </div>
    </DecisionForm>
  );
}

const OWN: { title: string; what: string; amount: number; state: Status; how?: string; undo?: boolean }[] = [
  { title: "Cuota de ronda, plazo 1 de 3", what: "Hasta el 31 de octubre", amount: 65, state: cash, how: "Lo marcó Pablo Reyes el 28 oct. Recibo 2026-0041", undo: true },
  { title: "Uniforme y polar", what: "Hasta el 28 de febrero", amount: 25, state: paid, how: "Con justificante, el 20 oct. Recibo 2026-0036" },
  { title: "Cuota de ronda, plazo 2 de 3", what: "Hasta el 31 de enero", amount: 65, state: pending },
  { title: "Cuota de ronda, plazo 3 de 3", what: "Hasta el 30 de abril", amount: 65, state: pending },
];

export function PersonPage({ isUndoing = false }: { isUndoing?: boolean }) {
  const [isOpen, setIsOpen] = useState(isUndoing);
  return (
    <KraalPage title="Hugo Navarro Gil" trail={[PAY, CONTROL]}>
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">130 €</p><p>le quedan por pagar</p></div>
            </BrandPanel>
            <Section level={2} title="Esta ronda"><Facts size="lines" facts={[{ label: "Sección", value: "Manada" }, { label: "Pagado", value: "90 €" }, { label: "En total", value: "220 €" }]} /></Section>
          </>
        }
      >
        <Section level={2} title="Sus pagos" note="2 de 4 pagados">
          <ul className="flex flex-col divide-y divide-line">
            {OWN.map((x) => (
              <li key={x.title} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-1 basis-[14rem] flex-col gap-1">
                  <p className="text-strong">{x.title}</p>
                  <p className="text-small text-ink-soft">{x.how ?? x.what}</p>
                  <StatusText {...x.state} />
                </div>
                <span className="text-strong tabular-nums">{eur(x.amount)}</span>
                <span className="flex tablet:min-w-[11rem] tablet:justify-end">
                  {x.undo && <Button size="sm" variant="ghost" onClick={() => setIsOpen(true)}><Undo2 aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Deshacer</Button>}
                  {x.state === pending && <Button size="sm">Marcar como pagado</Button>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      </PageLayout>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <DecisionForm title="Deshacer el pago de 65 € de Hugo Navarro" description="Vuelve a estar por pagar y el recibo 2026-0041 queda anulado. La familia lo verá así." confirmLabel="Deshacer el pago" onConfirm={never} onDone={none}>
          <ShortField field="w" label="Por qué" value="Marqué a la persona equivocada" missing={undefined} onChange={none} />
        </DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}

const Sum = ({ rows, total, label }: { rows: [string, number][]; total: number; label: string }) => (
  <dl className="flex flex-col divide-y divide-line tabular-nums">
    {rows.map(([k, v], i) => <div key={k} className="flex flex-wrap justify-between gap-x-4 py-2 first:pt-0"><dt>{k}</dt><dd className="whitespace-nowrap">{i ? (v < 0 ? "− " : "+ ") : ""}{eur(Math.abs(v))}</dd></div>)}
    <div className="flex flex-wrap justify-between gap-x-4 pt-2 text-strong"><dt>{label}</dt><dd className="whitespace-nowrap">{eur(total)}</dd></div>
  </dl>
);

const MOVES = [
  { id: "1", what: "Alquiler del local", day: "2 nov", where: "Banco", amount: -420 },
  { id: "2", what: "Material de Halloween", day: "30 oct", where: "Caja", amount: -80 },
  { id: "3", what: "Subvención del ayuntamiento", day: "21 oct", where: "Banco", amount: 300 },
  { id: "4", what: "Autobús de la salida de octubre", day: "12 oct", where: "Banco", amount: -700 },
];

export function BalancePage({ isRight = false, isNoting = false }: { isRight?: boolean; isNoting?: boolean }) {
  const [isOpen, setIsOpen] = useState(isNoting);
  const [kind, setKind] = useState<"out" | "in" | "move">("out");
  return (
    <KraalPage title="Cuadrar cuentas" trail={[PAY]} action={{ label: "Apuntar movimiento", icon: Plus, onSelect: () => setIsOpen(true) }}>
      <div className="flex flex-col gap-5 desktop:gap-4">
        {isRight ? (
          <Notice tone="settled"><p className="text-strong">Todo cuadra a 5 de noviembre</p><p>Lo apuntado coincide con lo que hay en el banco y en la caja.</p></Notice>
        ) : (
          <Notice tone="attention" action={<Button size="sm">Ver ese pago</Button>}>
            <p className="text-strong">En el banco hay 65 € menos de lo apuntado</p>
            <p>Coincide con un pago marcado a mano como transferencia: Leo Santos, plazo 1. Comprueba si llegó, o si falta apuntar un gasto.</p>
          </Notice>
        )}
        <div className="grid items-start gap-5 desktop:gap-4 min-[60rem]:grid-cols-2">
          <Pot title="Banco" label="Debería haber" total={3360} real={isRight ? "3360" : "3295"} diff={isRight ? 0 : -65}
            rows={[["Había el 1 de octubre", 1840], ["37 pagos por transferencia", 2405], ["Otros ingresos", 300], ["Gastos", -1120], ["Una devolución", -65]]} field="Saldo que ves en el banco" />
          <Pot title="Caja" label="Debería haber" total={155} real="155" diff={0}
            rows={[["Había el 1 de octubre", 40], ["3 pagos en mano", 195], ["Gastos", -80]]} field="Dinero que has contado" />
        </div>
        <Section level={2} title="Gastos y otros ingresos" note="Desde el 1 de octubre">
          <ul className="flex flex-col divide-y divide-line">
            {MOVES.map((m) => <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0"><span className="min-w-0"><span className="block">{m.what}</span><span className="text-small text-ink-soft">{m.day}, {m.where.toLowerCase()}</span></span><span className="whitespace-nowrap text-strong tabular-nums">{m.amount < 0 ? "− " : "+ "}{eur(Math.abs(m.amount))}</span></li>)}
          </ul>
        </Section>
      </div>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <DecisionForm title="Apuntar un gasto o ingreso" description="Solo lo que no es un pago de una familia: esos ya se cuentan." confirmLabel="Apuntar" onConfirm={never} onDone={none}>
          <div className="flex flex-col gap-4">
            <ChoiceField label="Qué es" options={[{ id: "out", label: "Gasto" }, { id: "in", label: "Ingreso" }, { id: "move", label: "De la caja al banco" }]} value={kind} onChange={setKind} />
            <ShortField field="c" label="Concepto" value="Alquiler del local" help="Sin nombres de educandos" missing={undefined} onChange={none} />
            <div className="grid gap-4 tablet:grid-cols-2">
              <ShortField field="a" label="Importe" inputMode="decimal" value="420" missing={undefined} onChange={none} />
              <ShortField field="d" type="date" label="Fecha" value="2026-11-02" missing={undefined} onChange={none} />
            </div>
            <ChoiceField label="De dónde sale" options={[{ id: "b", label: "Banco" }, { id: "c", label: "Caja" }]} value="b" onChange={none} />
          </div>
        </DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}

function Pot({ title, rows, total, label, field, real, diff }: { title: string; rows: [string, number][]; total: number; label: string; field: string; real: string; diff: number }) {
  return (
    <Section level={2} title={title}>
      <Sum rows={rows} total={total} label={label} />
      <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <div className="min-w-0 grow basis-[min(10rem,100%)]"><ShortField field={title} label={field} inputMode="decimal" value={real} missing={undefined} onChange={none} /></div>
        <Button>Comparar</Button>
      </div>
      <StatusText {...(diff ? { kind: "action", label: `Faltan ${eur(-diff)}` } : { kind: "done", label: "Cuadra" })} />
    </Section>
  );
}

export function PaymentsHome() {
  return (
    <KraalPage title="Pagos">
      <PageLayout
        actions={
          <>
            <Section level={2} title="Quién ha pagado">
              <div className="flex flex-col gap-1"><span className="flex justify-between gap-3"><span>Cuota de ronda</span><span className="text-small text-ink-soft tabular-nums">{Math.round((inOf / askedOf) * 100)} %</span></span><Meter value={inOf} max={askedOf} tone="settled" /></div>
              <PanelLinks links={[{ label: "Ver por persona", href: "/propuesta/control" }]} />
            </Section>
            <Section level={2} title="Cuentas">
              <Facts size="lines" facts={[{ label: "Banco", value: "Faltan 65 €" }, { label: "Caja", value: "Cuadra" }, { label: "Comparado", value: "Hoy" }]} />
              <PanelLinks links={[{ label: "Cuadrar cuentas", href: "/propuesta/cuadre" }]} />
            </Section>
          </>
        }
      >
        <Notice tone="attention" action={<Button size="sm">Ver qué falta</Button>}><p>Las cuentas no cuadran: en el banco hay 65 € menos de lo apuntado.</p></Notice>
        <MoneyStrip onRefunds={none} summary={{ inReview: 1, plansToConfirm: 0, refundsDue: 0, toPay: 13, toPayCents: 84500, overdue: 2, overdueCents: 13000 }} />
      </PageLayout>
    </KraalPage>
  );
}
