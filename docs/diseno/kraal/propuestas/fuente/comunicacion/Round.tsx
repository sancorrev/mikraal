"use client";

import { Megaphone } from "lucide-react";
import { useState } from "react";
import { BrandPanel } from "../BrandPanel";
import { DataTable } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FilterSelect } from "../FilterSelect";
import { FormPanel } from "../FormPanel";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { Figure, Strip } from "../payments/MoneyStrip";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { SearchField } from "../SearchField";
import { Section } from "../Section";
import { ShortField } from "../ShortField";
import { StatusChip, type Status } from "../StatusChip";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";

const ROSTER = { label: "Censo", href: "/censo" };
const ROUND = "/censo/renovacion";
const none = () => {};
const never = async () => undefined;
const Ornament = () => <QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />;
const ALL = { id: "all", label: "Todas" };

const CAPS = [["Castores", 12, 20], ["Manada", 21, 24], ["Tropa", 32, 30], ["Clan", 9, undefined]] as const;

export function NewRoundPage() {
  return (
    <KraalPage title="Preparar la ronda 2027–28" trail={[ROSTER]}>
      <PageLayout
        actions={
          <>
            <Section level={2} title="Qué pasa después">
              <p>Al guardar no se avisa a nadie. Verás a qué sección pasa cada educando y, cuando esté bien, abrirás la renovación.</p>
            </Section>
            <Button variant="primary" size="lg">Guardar y revisar secciones</Button>
            <Button size="lg">Cancelar</Button>
          </>
        }
      >
        <FormPanel>
          <div className="grid gap-4 tablet:grid-cols-3">
            <ShortField field="n" label="Nombre" value="2027–28" missing={undefined} onChange={none} />
            <ShortField field="f" type="date" label="Empieza" value="2027-09-01" missing={undefined} onChange={none} />
            <ShortField field="t" type="date" label="Acaba" value="2028-08-31" missing={undefined} onChange={none} />
          </div>
          <div className="tablet:max-w-[16rem]"><ShortField field="d" type="date" label="Último día para renovar" value="2027-07-15" help="Lo podrás ampliar, no adelantar" missing={undefined} onChange={none} /></div>
        </FormPanel>
        <FormPanel>
          <div className="flex flex-col gap-1"><p className="text-strong">Plazas de cada sección</p><p className="text-small text-ink-soft">Son las de ahora. Cámbialas si la ronda que viene será distinta. Vacío es sin límite.</p></div>
          <div className="grid grid-cols-2 gap-4 tablet:grid-cols-4">
            {CAPS.map(([name, , cap]) => <ShortField key={name} field={name} label={name} inputMode="numeric" value={cap ? String(cap) : ""} missing={undefined} onChange={none} />)}
          </div>
        </FormPanel>
      </PageLayout>
    </KraalPage>
  );
}

const MOVES = [
  { id: "a", name: "Vera Molina Soto", age: 8, from: "Castores", to: "Manada" },
  { id: "b", name: "Hugo Navarro Gil", age: 12, from: "Manada", to: "Manada", stays: true },
  { id: "c", name: "Mario Herrero Campos", age: 12, from: "Manada", to: "Tropa" },
  { id: "d", name: "Irene Ortega Pardo", age: 12, from: "Manada", to: "Tropa" },
  { id: "e", name: "Leo Santos Prieto", age: 12, from: "Manada", to: "Tropa" },
  { id: "f", name: "Aitor Ruiz Vega", age: 18, from: "Tropa", to: "Clan" },
  { id: "g", name: "Daniel Roca Sanz", age: 22, from: "Clan" },
];
type Move = (typeof MOVES)[number];
const passes: Status = { kind: "note", label: "Cambia de sección" };
const stays: Status = { kind: "neutral", label: "Se queda este año" };
const out: Status = { kind: "action", label: "Supera la edad de Clan" };
const moveOf = (m: Move) => (!m.to ? out : m.stays ? stays : passes);

export function PreviewPage({ chosen = [], isOpening = false }: { chosen?: string[]; isOpening?: boolean }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(chosen));
  const [isOpen, setIsOpen] = useState(isOpening);
  return (
    <KraalPage title="Ronda 2027–28" trail={[ROSTER]} action={{ label: "Abrir renovación", icon: Megaphone, onSelect: () => setIsOpen(true) }}>
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<Ornament />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">74</p><p>pueden renovar, de 61 familias</p></div>
            </BrandPanel>
            <Section level={2} title="Cómo quedan las secciones">
              <ul className="flex flex-col gap-3">
                {CAPS.map(([name, n, cap]) => (
                  <li key={name} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-3"><span>{name}</span><span className="text-small tabular-nums">{cap ? `${n} de ${cap}` : `${n}, sin límite`}</span></span>
                    {cap && <Meter value={n} max={cap} />}
                    {cap && n > cap && <StatusChip kind="action" label={`${n - cap} más que sus plazas`} className="self-start" />}
                  </li>
                ))}
              </ul>
            </Section>
          </>
        }
        actions={
          <Section level={2} title="Fechas">
            <Facts size="lines" facts={[{ label: "Ronda", value: "Del 1 sep 2027 al 31 ago 2028" }, { label: "Renovar", value: "Hasta el 15 jul 2027" }]} />
            <Button>Cambiar fechas y plazas</Button>
            <Button>Cancelar esta ronda</Button>
          </Section>
        }
      >
        <Notice><p>Todavía no lo sabe ninguna familia. Revisa quién cambia de sección y abre la renovación cuando esté bien.</p></Notice>
        <Toolbar>
          <SearchField label="Buscar por nombre" value="" onChange={none} className="compact:w-[15rem]" />
          <FilterSelect label="Ver" options={[{ id: "all", label: "Todos", count: 75 }, { id: "ch", label: "Con cambios", count: 19 }]} value="ch" every="all" onChange={none} />
          <FilterSelect label="Sección de ahora" options={[ALL]} value="all" every="all" onChange={none} />
        </Toolbar>
        <DataTable
          label="Quién cambia de sección" rows={MOVES} rowId={(m) => m.id} rowName={(m) => m.name} footer="19 con cambios, 56 sin cambios"
          selection={{ selected, onChange: setSelected, countLabel: (n) => (n === 1 ? "1 educando seleccionado" : `${n} educandos seleccionados`), actions: (ids, main) => <><Button size="sm" variant={main} aria-disabled={!ids.length}>Que se queden este año</Button></> }}
          columns={[
            { id: "n", header: "Educando", width: 13, cell: (m) => <span className="text-strong">{m.name}</span> },
            { id: "a", header: "Edad de ronda", width: 6.5, cell: (m) => m.age },
            { id: "f", header: "Ahora", width: 6, cell: (m) => m.from },
            { id: "t", header: "En 2027–28", width: 7, cell: (m) => m.to ?? <span className="text-ink-soft">No renueva</span> },
            { id: "s", header: "Qué pasa", width: 12, cell: (m) => <StatusChip {...moveOf(m)} /> },
          ]}
          inBrief={(m) => ({ lead: <Avatar name={m.name} />, aside: `${m.age} años`, details: [{ text: !m.to ? "Ahora en Clan" : m.stays ? `Sigue en ${m.to}` : `De ${m.from} a ${m.to}` }], statuses: m.stays || !m.to ? [moveOf(m)] : [] })}
        />
      </PageLayout>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <DecisionForm title="Abrir la renovación 2027–28" description="Avisaremos a 61 familias para que renueven antes del 15 de julio. Después no podrás cambiar las fechas de la ronda ni las plazas; el plazo sí se puede ampliar." confirmLabel="Abrir con Tropa por encima" backLabel="Volver a revisar" onConfirm={never} onDone={none}>
          <Notice tone="attention"><p className="text-strong">Tropa tendría 32 educandos y 30 plazas</p><p>Puedes dejar a alguien en Manada un año más, subir las plazas o abrirla así.</p></Notice>
          <p>Daniel Roca supera la edad de Clan y no entra en la renovación. Tendrás que resolverlo aparte.</p>
        </DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}

const renewed: Status = { kind: "done", label: "Renovada" };
const half: Status = { kind: "neutral", label: "A medias" };
const todo: Status = { kind: "neutral", label: "Sin empezar" };
const not: Status = { kind: "action", label: "No continúa" };
const FOLLOWED = [
  { id: "a", name: "Irene Ortega Pardo", to: "Tropa", state: not, when: "Lo dijo el 24 jun" },
  { id: "b", name: "Mario Herrero Campos", to: "Tropa", state: half, when: "Último paso, el 28 jun" },
  { id: "c", name: "Vera Molina Soto", to: "Manada", state: todo, when: "Recordado el 21 jun" },
  { id: "d", name: "Hugo Navarro Gil", to: "Manada", state: todo, when: "Sin recordar" },
  { id: "e", name: "Nora Herrero Campos", to: "Tropa", state: renewed, when: "El 19 jun" },
  { id: "f", name: "Leo Santos Prieto", to: "Tropa", state: renewed, when: "El 17 jun" },
];
const BY_SECTION = [["Castores", 9, 12], ["Manada", 12, 21], ["Tropa", 19, 32], ["Clan", 6, 9]] as const;

export function TrackingPage({ asking, done, chosen = [] }: { asking?: "remind" | "extend"; done?: string; chosen?: string[] }) {
  const [open, setOpen] = useState(asking);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(chosen));
  return (
    <KraalPage title="Renovación 2027–28" trail={[ROSTER]}>
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<Ornament />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">46 de 74</p><p>han renovado</p></div>
            </BrandPanel>
            <Section level={2} title="Plazo">
              <p>Hasta el jueves 15 de julio. Quedan 15 días.</p>
              <Button variant="primary" size="lg" onClick={() => setOpen("remind")}>Recordar a 29 personas</Button>
              <Button size="lg" onClick={() => setOpen("extend")}>Ampliar el plazo</Button>
            </Section>
          </>
        }
        actions={
          <Section level={2} title="Renovadas por sección">
            <ul className="flex flex-col gap-3">
              {BY_SECTION.map(([name, n, of]) => (
                <li key={name} className="flex flex-col gap-1"><span className="flex justify-between gap-3"><span>{name}</span><span className="text-small text-ink-soft tabular-nums">{n} de {of}</span></span><Meter value={n} max={of} tone="settled" /></li>
              ))}
            </ul>
          </Section>
        }
      >
        <DoneNotice text={done} />
        <Strip>
          <Figure label="No continúan" value="3" note="Bajas por tramitar" asks onSelect={none} />
          <Figure label="Sin empezar" value="14" note="19 %" onSelect={none} />
          <Figure label="A medias" value="11" note="15 %" onSelect={none} />
          <Figure label="Renovadas" value="46" note="62 %" onSelect={none} />
        </Strip>
        <Toolbar>
          <SearchField label="Buscar por nombre" value="" onChange={none} className="compact:w-[15rem]" />
          <FilterSelect label="Cómo va" options={[{ id: "all", label: "Todos" }]} value="all" every="all" onChange={none} />
          <FilterSelect label="Sección" options={[ALL]} value="all" every="all" onChange={none} />
        </Toolbar>
        <DataTable
          label="Renovación de cada educando" rows={FOLLOWED} rowId={(m) => m.id} rowName={(m) => m.name} rowHref={() => "/censo"} footer="6 de 74 educandos"
          selection={{ selected, onChange: setSelected, countLabel: (n) => (n === 1 ? "1 educando seleccionado" : `${n} educandos seleccionados`), actions: (ids, main) => <Button size="sm" variant={main} aria-disabled={!ids.length}>Recordar a su familia</Button> }}
          columns={[
            { id: "n", header: "Educando", width: 13, cell: (m) => <span className="text-strong">{m.name}</span> },
            { id: "t", header: "En 2027–28", width: 7, cell: (m) => m.to },
            { id: "s", header: "Cómo va", width: 9, cell: (m) => <StatusChip {...m.state} /> },
            { id: "w", header: "Lo último", width: 11, cell: (m) => <span className="text-ink-soft">{m.when}</span> },
          ]}
          inBrief={(m) => ({ lead: <Avatar name={m.name} />, aside: m.to, details: [{ text: m.when }], statuses: [m.state] })}
        />
      </PageLayout>
      <ReviewDialog isOpen={open === "remind"} onOpenChange={() => setOpen(undefined)}>
        <DecisionForm title="Recordar la renovación" description="Llegará un correo a 29 personas, de las familias que no han terminado. A quien dijo que no continúa no le llega." confirmLabel="Recordar a 29 personas" onConfirm={never} onDone={none}><p className="text-small text-ink-soft">Cada persona recibe uno al día como mucho.</p></DecisionForm>
      </ReviewDialog>
      <ReviewDialog isOpen={open === "extend"} onOpenChange={() => setOpen(undefined)}>
        <DecisionForm title="Ampliar el plazo" description="Ahora acaba el 15 de julio. No se avisa a las familias: si quieres que lo sepan, mándales un recordatorio." confirmLabel="Ampliar el plazo" onConfirm={never} onDone={none}><ShortField field="d" type="date" label="Nuevo último día" value="2027-07-31" missing={undefined} onChange={none} /></DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}

const LEAVING = [
  { id: "a", name: "Irene Ortega Pardo", section: "Manada", when: "Lo dijo el 24 jun" },
  { id: "b", name: "Bruno Lara Peña", section: "Tropa", when: "Lo dijo el 26 jun" },
  { id: "c", name: "Sara Gómez Ruiz", section: "Tropa", when: "Lo dijo el 27 jun" },
];

/** What the secretary sees of it. */
export function LeavingPage() {
  return (
    <KraalPage title="Renovación 2027–28" trail={[ROSTER]}>
      <PageLayout
        summary={<Section level={2} title="Cómo va"><Facts size="lines" facts={[{ label: "Renovadas", value: "46" }, { label: "A medias", value: "11" }, { label: "Sin empezar", value: "14" }, { label: "No continúan", value: "3" }, { label: "Plazo", value: "Hasta el 15 jul" }]} /></Section>}
      >
        <Section level={2} title="No continúan" note="3 bajas por tramitar">
          <p>Su familia ha dicho que no sigue. Puede cambiar de idea hasta que tramites la baja.</p>
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {LEAVING.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 last:pb-0">
                <span className="min-w-0 flex-1 basis-[12rem]"><span className="block text-strong">{m.name}</span><span className="block text-small text-ink-soft">{m.section}. {m.when}</span></span>
                <Button size="sm" variant="ghost">Tramitar baja</Button>
              </li>
            ))}
          </ul>
        </Section>
      </PageLayout>
    </KraalPage>
  );
}
