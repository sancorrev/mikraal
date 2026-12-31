"use client";

import { ExternalLink, Pencil, Plus, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BrandPanel } from "../BrandPanel";
import { DataTable } from "../DataTable";
import { Facts } from "../Facts";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { FilterSelect } from "../FilterSelect";
import { FormPanel } from "../FormPanel";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { PageLayout } from "../PageLayout";
import { LookForIt } from "../payments/LookForIt";
import { Section } from "../Section";
import { SectionsField } from "../SectionsField";
import { ShortField } from "../ShortField";
import { StatusChip, type Status } from "../StatusChip";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

const PAY = { label: "Pagos", href: "/pagos" };
const LIST = { label: "Pedidos", href: "/propuesta" };
const none = () => {};

const FORMS = [
  { id: "1", title: "Uniforme y polar", until: "10 feb", orders: 18, paid: 32100, asked: 61200, state: { kind: "neutral", label: "Abierto" } as Status },
  { id: "2", title: "Camiseta del aniversario", until: "15 nov", orders: 41, paid: 49200, asked: 49200, state: { kind: "action", label: "Por entregar", detail: "12" } as Status },
  { id: "3", title: "Pañoletas nuevas", until: "1 oct", orders: 27, paid: 16200, asked: 16200, state: { kind: "done", label: "Entregado" } as Status },
];
const eur = (c: number) => `${(c / 100).toLocaleString("es-ES", { minimumFractionDigits: c % 100 ? 2 : 0 })} €`;

export function OrderFormsPage() {
  return (
    <KraalPage title="Pedidos" trail={[PAY]} action={{ label: "Nuevo pedido", icon: Plus, href: "/propuesta/nuevo" }}>
      <DataTable
        label="Pedidos" rows={FORMS} rowId={(x) => x.id} rowName={(x) => x.title} rowHref={() => "/propuesta/uno"} footer="3 pedidos"
        columns={[
          { id: "t", header: "Pedido", width: 14, cell: (x) => <span className="text-strong">{x.title}</span> },
          { id: "u", header: "Se pide hasta", width: 8, cell: (x) => x.until },
          { id: "o", header: "Han pedido", width: 7, cell: (x) => x.orders },
          { id: "p", header: "Pagado", width: 13, cell: (x) => <span className="flex max-w-[15rem] flex-col gap-1 py-1"><span className="tabular-nums">{eur(x.paid)} de {eur(x.asked)}</span><Meter value={x.paid} max={x.asked} tone="settled" /></span> },
          { id: "s", header: "Estado", width: 11, cell: (x) => <StatusChip {...x.state} /> },
        ]}
        inBrief={(x) => ({ details: [{ text: `Hasta el ${x.until} · ${x.orders} pedidos` }, { text: `${eur(x.paid)} de ${eur(x.asked)}` }], statuses: [x.state] })}
      />
    </KraalPage>
  );
}

/** One state for each order: what is next, paying it or handing it over. */
const stateOf = (x: { pay: Status; given: boolean }): Status => (x.given ? given : x.pay === paid ? { kind: "action", label: "Por entregar" } : x.pay);
const paid: Status = { kind: "done", label: "Pagado" }; const pending: Status = { kind: "neutral", label: "Por pagar" };
const review: Status = { kind: "neutral", label: "Pago en revisión" }; const given: Status = { kind: "done", label: "Entregado" };
const ORDERS = [
  { id: "a", name: "Lucía Herrero Campos", what: "1 polar M, 2 pañoletas", section: "Tropa", total: 3700, pay: paid, given: false },
  { id: "b", name: "Hugo Navarro Gil", what: "1 polar 10-12", section: "Manada", total: 2500, pay: paid, given: true },
  { id: "c", name: "Mario Herrero Campos", what: "1 camisa 10-12", section: "Manada", total: 2200, pay: review, given: false },
  { id: "d", name: "Aitor Ruiz Vega", what: "1 polar L, 1 camisa L", section: "Esculta", total: 4700, pay: pending, given: false },
  { id: "e", name: "Vera Molina Soto", what: "1 pañoleta", section: "Castores", total: 600, pay: paid, given: false },
];
const UNITS = [["Polar del grupo", [["8-10", 2], ["10-12", 5], ["S", 1], ["M", 3], ["L", 2]]], ["Camisa de uniforme", [["10-12", 4], ["S", 2], ["L", 1]]], ["Pañoleta", [["", 9]]]] as const;

export function OrderFormPage() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(["a", "e"]));
  return (
    <KraalPage title="Uniforme y polar" trail={[PAY, LIST]} >
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">18</p><p>han pedido algo</p></div>
            </BrandPanel>
            <Section level={2} title="Para encargar" note="29 unidades">
              <ul className="flex flex-col divide-y divide-line">
                {UNITS.map(([name, sizes]) => (
                  <li key={name} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                    <p className="flex justify-between gap-3 text-strong"><span>{name}</span><span className="tabular-nums">{sizes.reduce((n, [, c]) => n + c, 0)}</span></p>
                    {sizes[0][0] !== "" && <p className="flex flex-wrap gap-x-4 text-small text-ink-soft tabular-nums">{sizes.map(([s, c]) => <span key={s}>{s}: <b className="text-ink">{c}</b></span>)}</p>}
                  </li>
                ))}
              </ul>
            </Section>
          </>
        }
        actions={
          <Section level={2} title="El pedido">
            <Facts size="lines" facts={[{ label: "Se pide", value: "Hasta el 10 de febrero" }, { label: "Se paga", value: "Hasta el 28 de febrero" }, { label: "Para", value: "Todo el grupo" }]} />
            <Button asChild><Link href="/propuesta/nuevo"><Pencil aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Editar</Link></Button>
            <Button>Cerrar el pedido</Button>
          </Section>
        }
      >
        <Section level={2} title="Pagado" note="52 %">
          <p><span className="text-heading tabular-nums">321 €</span> <span className="text-ink-soft tabular-nums">de 612 €</span></p>
          <Meter value={321} max={612} tone="settled" />
        </Section>
        <div className="flex"><FilterSelect label="Mostrar" options={[{ id: "all", label: "Todos" }, { id: "x", label: "Por entregar" }, { id: "y", label: "Sin pagar" }]} value="all" onChange={none} /></div>
        <DataTable
          label="Quién ha pedido qué" rows={ORDERS} rowId={(x) => x.id} rowName={(x) => x.name} footer="18 pedidos"
          selection={{ selected, onChange: setSelected, countLabel: (n) => (n === 1 ? "1 pedido seleccionado" : `${n} pedidos seleccionados`), actions: (ids, main) => <Button size="sm" variant={main} aria-disabled={!ids.length}>Marcar como entregados</Button> }}
          columns={[
            { id: "n", header: "Para quién", width: 12, cell: (x) => <><span className="text-strong">{x.name}</span></> },
            { id: "w", header: "Qué", width: 12, cell: (x) => x.what },
            { id: "t", header: "Total", width: 5, cell: (x) => <span className="tabular-nums">{eur(x.total)}</span> },
            { id: "p", header: "Estado", width: 10.5, cell: (x) => <StatusChip {...stateOf(x)} /> },
          ]}
          inBrief={(x) => ({ aside: eur(x.total), details: [{ text: x.what }], statuses: [stateOf(x)] })}
        />
      </PageLayout>
    </KraalPage>
  );
}

const ITEMS = [["Polar del grupo", "25", "8-10, 10-12, S, M, L, XL"], ["Camisa de uniforme", "22", "8-10, 10-12, S, M, L"], ["Pañoleta", "6", ""]];

export function NewOrderForm() {
  return (
    <KraalPage title="Nuevo pedido" trail={[PAY, LIST]}>
      <PageLayout
        actions={
          <>
            <FamilyView icon={Smartphone} title="Cómo lo ve la familia">
              <FamilyFrame>
                <p className="text-strong">Uniforme y polar</p><p className="text-small text-ink-soft">Puedes pedir hasta el 10 de febrero</p>
                <ul className="flex flex-col divide-y divide-line">{ITEMS.map(([n, c]) => <li key={n} className="flex justify-between gap-3 py-2 last:pb-0"><span>{n}</span><span className="whitespace-nowrap text-strong tabular-nums">{c} €</span></li>)}</ul>
              </FamilyFrame>
              <p className="text-small text-ink-soft">Solo paga quien pide algo. A las demás familias no se les pide nada.</p>
            </FamilyView>
            <Button variant="primary" size="lg">Abrir el pedido</Button>
            <Button size="lg">Cancelar</Button>
          </>
        }
      >
        <FormPanel>
          <ShortField field="t" label="Título" value="Uniforme y polar" missing={undefined} onChange={none} />
          <div className="grid gap-4 tablet:grid-cols-2">
            <ShortField field="a" type="date" label="Se puede pedir hasta" value="2027-02-10" missing={undefined} onChange={none} />
            <ShortField field="b" type="date" label="Se paga hasta" value="2027-02-28" missing={undefined} onChange={none} />
          </div>
          <SectionsField label="Para quién" sections={[]} isForAll sectionIds={new Set()} missing={undefined} onChange={none} />
        </FormPanel>
        <FormPanel>
          <fieldset className="flex min-w-0 flex-col gap-4">
            <legend className="mb-3 text-strong">Artículos</legend>
            {ITEMS.map(([name, price, sizes], i) => (
              <div key={name} className="flex items-end gap-2 border-b border-line pb-4 last-of-type:border-0">
                <div className="grid min-w-0 flex-1 gap-3 tablet:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,6fr)]">
                  <ShortField field={`n${i}`} label="Artículo" value={name!} missing={undefined} onChange={none} />
                  <ShortField field={`p${i}`} label="Precio" inputMode="decimal" value={price!} missing={undefined} onChange={none} />
                  <ShortField field={`s${i}`} label="Tallas, con comas" value={sizes!} missing={undefined} onChange={none} />
                </div>
                <Button variant="ghost" size="icon" aria-label={`Quitar ${name}`}><X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button>
              </div>
            ))}
            <Button size="sm" className="self-start"><Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Añadir artículo</Button>
          </fieldset>
        </FormPanel>
      </PageLayout>
    </KraalPage>
  );
}

/** One transfer that pays several parts: what has to be found in the bank is the total. */
export function ProofOfSeveral() {
  return (
    <KraalPage title="Justificantes" trail={[PAY]}>
      <Card className="max-w-[44rem]">
        <div className="flex flex-col gap-4">
          <div><h2 className="text-heading">Lucía Herrero: Cuota de ronda, plazos 1, 2 y 3</h2><p className="text-small text-ink-soft">Tropa · Lo envió Ana Campos el 12 ene</p></div>
          <LookForIt amount="195 €" reference="CUO27-3HD-9PX" />
          <Section title="Qué paga" note="3 plazos">
            <ul className="flex flex-col divide-y divide-line">{["31 de enero", "30 de abril", "30 de junio"].map((d, i) => <li key={d} className="flex justify-between py-2 first:pt-0 last:pb-0"><span>Plazo {i + 1}, hasta el {d}</span><span className="whitespace-nowrap text-strong tabular-nums">65 €</span></li>)}</ul>
          </Section>
          <Button size="sm" className="self-start"><ExternalLink aria-hidden="true" className="size-icon-sm" strokeWidth={1.75} />Abrir el justificante</Button>
          <div className="flex flex-col gap-2 border-t border-line pt-4"><Button variant="primary" size="lg">Está en el banco: dar por pagados los tres</Button><Button size="lg">Pedir otro justificante</Button></div>
        </div>
      </Card>
    </KraalPage>
  );
}

/** Only the panel that changes in the form of an activity. */
export function ActivityParts() {
  return (
    <KraalPage title="Nueva actividad" trail={[{ label: "Actividades", href: "/actividades" }]}>
      <div className="max-w-[44rem]"><FormPanel>
        <div className="grid gap-4 tablet:grid-cols-2">
          <ShortField field="p" label="Precio por persona" inputMode="decimal" value="290" missing={undefined} onChange={none} />
          <ShortField field="u" type="date" label="Inscripción hasta" value="2027-03-10" missing={undefined} onChange={none} />
        </div>
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-3 text-strong">En 2 plazos</legend>
          {[["2027-03-15", "100"], ["2027-04-30", "190"]].map(([d, c], i) => (
            <div key={d} className="flex flex-wrap items-end gap-2">
              <div className="max-tablet:grow max-tablet:basis-[11rem] tablet:w-[11rem]"><ShortField field={`d${i}`} type="date" label={`Plazo ${i + 1}, hasta`} value={d!} missing={undefined} onChange={none} /></div>
              <div className="min-w-0 grow basis-[5rem] tablet:max-w-[7rem]"><ShortField field={`c${i}`} label="Importe" inputMode="decimal" value={c!} missing={undefined} onChange={none} /></div>
              <Button variant="ghost" size="icon" aria-label={`Quitar el plazo ${i + 1}`}><X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button>
            </div>
          ))}
          <Button size="sm" className="self-start"><Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Añadir plazo</Button>
          <p className="text-small text-ink-soft">Suman 290 €. Quien quiera puede pagarlo todo de una vez.</p>
        </fieldset>
      </FormPanel></div>
    </KraalPage>
  );
}
