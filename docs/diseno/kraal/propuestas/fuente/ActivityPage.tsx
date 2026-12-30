"use client";

import { Ban, Eye, Lock, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BrandPanel } from "@/components/BrandPanel";
import { DataTable, type Column, type RowInBrief } from "@/components/DataTable";
import { DoneNotice } from "@/components/DoneNotice";
import { Facts } from "@/components/Facts";
import { FilterSelect } from "@/components/FilterSelect";
import { FilterToggle } from "@/components/FilterToggle";
import { KraalPage } from "@/components/frame/KraalPage";
import { Meter } from "@/components/Meter";
import { QuietMosaic } from "@/components/mosaic/QuietMosaic";
import { Notice } from "@/components/Notice";
import { PageLayout } from "@/components/PageLayout";
import { SearchField } from "@/components/SearchField";
import { Section } from "@/components/Section";
import { StateMessage } from "@/components/states/StateMessage";
import { StatusChip, type Status } from "@/components/StatusChip";
import { Toolbar } from "@/components/Toolbar";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { CancelDialog, OfferDialog, PlacesDialog, reminded, SignUpDialog } from "./Dialogs";
import { capital, dayNumber, daysBetween, familiesOf, forWhom, held, hours, inLine, KINDS, money, monthName, placed, plural, save, shortDay, TODAY, unsigned, useActivity, useViewer, when, type Activity, type Signup } from "./data";

type Asking = { what: "cancel" | "places" | "signUp" } | { what: "offer"; signup: Signup };

/** Who goes, what each one lacks and, at the right, what the activity is. */
export function ActivityPage({ id }: { id: string }) {
  const activity = useActivity(id);
  const { canManage, canSignUp, seesHealth } = useViewer();
  const [done, setDone] = useState<string>();
  const [asking, setAsking] = useState<Asking>();
  const [wasReminded, setReminded] = useState(false);
  if (!activity) return null;
  const isOpen = activity.status === "published", takes = activity.terms !== undefined && isOpen;
  const pending = unsigned(activity), families = familiesOf(pending);
  const close = () => setAsking(undefined);
  const change = (part: Partial<Activity>, text: string) => { save({ ...activity, ...part }); setDone(text); };
  return (
    <KraalPage
      title={activity.title}
      trail={[{ label: "Actividades", href: "/actividades" }]}
      action={takes && canSignUp ? { label: "Inscribir", icon: UserPlus, onSelect: () => setAsking({ what: "signUp" }) } : undefined}
    >
      <PageLayout summary={
        <>
          <Summary activity={activity} canEdit={canManage && isOpen} onPlaces={() => setAsking({ what: "places" })} />
          {takes && <WaitingList activity={activity} canManage={canManage} onOffer={(signup) => setAsking({ what: "offer", signup })} />}
        </>
      } actions={
        <>
          {takes && seesHealth && <HealthRecords activity={activity} />}
          {canManage && isOpen && (
            <Button variant="ghost" className="self-center text-ink-soft hover:text-ink" onClick={() => setAsking({ what: "cancel" })}><Ban aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Cancelar la actividad</Button>
          )}
        </>
      }>
        {activity.status === "cancelled" && <Notice><p>Cancelada el mié 4 nov. Las familias la siguen viendo en su calendario, con esa palabra.</p></Notice>}
        <DoneNotice text={done} />
        {takes && pending.length > 0 && canManage && !wasReminded && (
          <Notice tone="attention" action={<Button size="sm" onClick={() => { setReminded(true); setDone(reminded(activity, families)); }}>Recordar a {plural(families, "familia", "familias")}</Button>}>
            <p>{pending.length === 1 ? "Falta 1 firma. Hasta que llegue, esa persona no cuenta como que va." : `Faltan ${pending.length} firmas. Hasta que lleguen, esas personas no cuentan como que van.`}</p>
          </Notice>
        )}
        {takes ? <><Figures activity={activity} /><Signups activity={activity} /></> : <About activity={activity} />}
      </PageLayout>
      {asking?.what === "cancel" && <CancelDialog activity={activity} onClose={close} onConfirm={() => change({ status: "cancelled" }, "Actividad cancelada. Hemos avisado a las familias.")} />}
      {asking?.what === "places" && <PlacesDialog activity={activity} onClose={close} onConfirm={(places) => change({ terms: { ...activity.terms!, places } }, `Ahora hay ${places} plazas.`)} />}
      {asking?.what === "signUp" && <SignUpDialog activity={activity} onClose={close} onConfirm={(name) => change({ signups: [{ id: `x-${name}`, name, section: "Tropa", status: "place", authorization: "to-sign", origin: "kraal", on: TODAY, health: "filled" }, ...activity.signups] }, `${name} tiene la plaza guardada. Falta la firma de su familia.`)} />}
      {asking?.what === "offer" && <OfferDialog activity={activity} name={asking.signup.name} onClose={close} onConfirm={() => change({ signups: activity.signups.map((s) => (s.id === asking.signup.id ? { ...s, status: "offered" } : s)) }, `Plaza ofrecida a ${asking.signup.name}. Su familia tiene ${activity.terms?.hours} horas.`)} />}
    </KraalPage>
  );
}

/** The numbers of the whole activity, in one strip: whoever sees only one section also needs them. */
function Figures({ activity }: { activity: Activity }) {
  const { terms } = activity;
  const taken = placed(activity).length, signed = taken - unsigned(activity).length, offered = held(activity).length - taken;
  const left = terms?.until ? daysBetween(TODAY, terms.until) : undefined;
  return (
    <Card>
      <dl className="-ml-4 grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-y-4 overflow-hidden">
        <Figure label="Con plaza" value={terms?.places ? `${taken} de ${terms.places}` : String(taken)}>{terms?.places && <Meter value={taken} max={terms.places} />}{offered > 0 && <p className="text-small text-ink-soft">{offered === 1 ? "Otra, ofrecida" : `Otras ${offered}, ofrecidas`}</p>}</Figure>
        <Figure label="Con la firma" value={`${signed} de ${taken}`}><Meter value={signed} max={taken} tone="settled" /></Figure>
        {left !== undefined && <Figure className="max-tablet:col-span-full" label="Plazo para inscribirse" value={`Hasta el ${shortDay(terms!.until!)}`}><p className="text-small text-ink-soft">{left > 0 ? `Quedan ${plural(left, "día", "días")}` : "Ha terminado"}</p></Figure>}
      </dl>
    </Card>
  );
}
const Figure = ({ label, value, className, children }: { label: string; value: string; className?: string; children?: React.ReactNode }) => (
  <div className={cn("-ml-px flex flex-col gap-1 border-l border-line px-4", className)}>
    <dt className="text-label text-ink-soft">{label}</dt>
    <dd className="text-heading tabular-nums">{value}</dd>
    {children && <dd>{children}</dd>}
  </div>
);

const ANSWERS: Readonly<Record<NonNullable<Signup["authorization"]>, Status>> = {
  "to-sign": { kind: "action", label: "Falta la firma" },
  "to-sign-again": { kind: "action", label: "Falta firmar otra vez" },
  signed: { kind: "done", label: "Firmada" },
};
const COLUMNS: Column<Signup>[] = [
  { id: "name", header: "Educando", width: 14, cell: ({ name }) => <span className="flex items-center gap-3 compact:gap-2"><Avatar name={name} /><span className="text-strong">{name}</span></span> },
  { id: "section", header: "Sección", width: 7, cell: ({ section }) => section },
  { id: "authorization", header: "Autorización", width: 12, cell: ({ authorization }) => <StatusChip {...ANSWERS[authorization!]} /> },
  { id: "on", header: "Inscripción", width: 13, cell: ({ on, origin }) => <>{shortDay(on)}{origin === "kraal" && <span className="text-ink-soft">, por el kraal</span>}</> },
];

/** On a phone, as in the roster (S421): the same line, with what they lack said whole. */
const inBrief = ({ name, section, authorization, origin }: Signup): RowInBrief => ({
  lead: <Avatar name={name} />,
  aside: section,
  details: origin === "kraal" ? [{ text: "Inscripción hecha por el kraal" }] : [],
  statuses: [ANSWERS[authorization!]],
});

function Signups({ activity }: { activity: Activity }) {
  const { sees } = useViewer();
  const [isOnlyUnsigned, setIsOnlyUnsigned] = useState(false);
  const [section, setSection] = useState("every");
  const [written, setWritten] = useState("");
  const theirs = placed(activity).filter((s) => !sees || s.section === sees);
  const lacking = theirs.filter(({ authorization }) => authorization !== "signed");
  const shown = (isOnlyUnsigned ? lacking : [...lacking, ...theirs.filter((s) => !lacking.includes(s))]).filter((s) => (section === "every" || s.section === section) && s.name.toLowerCase().includes(written.trim().toLowerCase()));
  const sections = [...new Set(theirs.map((s) => s.section))];
  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      <Toolbar>
        <SearchField label="Buscar por nombre" value={written} onChange={setWritten} className="compact:w-sidebar-width" />
        {sections.length > 1 && <FilterSelect label="Sección" every="every" options={[{ id: "every", label: "Todas" }, ...sections.map((name) => ({ id: name, label: name }))]} value={section} onChange={setSection} />}
        <FilterToggle label="Sin firmar" count={lacking.length} isOn={isOnlyUnsigned} onChange={setIsOnlyUnsigned} />
      </Toolbar>
      {shown.length === 0
        ? <Card><StateMessage icon={Search} title={theirs.length ? "Nadie así" : "Todavía no hay nadie"} text={theirs.length ? "Prueba con otro nombre o quita el filtro." : "Cuando una familia inscriba a alguien, saldrá aquí."} /></Card>
        : <DataTable label="Quién va" rows={shown} columns={COLUMNS} rowId={({ id }) => id} rowName={({ name }) => name} rowHref={() => "/censo"} inBrief={inBrief} footer={sees ? `${plural(shown.length, "educando", "educandos")} de ${sees}. Los totales son de toda la actividad.` : plural(shown.length, "educando", "educandos")} />}
    </div>
  );
}

/** What it is, one thing per line, and at its foot the way to change it. How many places there are is said in the figures. */
function Summary({ activity, canEdit, onPlaces }: { activity: Activity; canEdit: boolean; onPlaces: () => void }) {
  const left = daysBetween(TODAY, activity.from), { terms } = activity;
  return (
    <>
      <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
        <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
          <p className="text-heading">{when(activity)}</p>
          <p>{activity.status === "cancelled" ? "Cancelada" : left > 1 ? `Faltan ${left} días` : left === 1 ? "Es mañana" : "Ya ha pasado"}</p>
        </div>
      </BrandPanel>
      <Section level={2} title={KINDS[activity.kind]}>
        <Facts size="lines" facts={[
          { label: "Para", value: activity.kind === "council" ? "Solo el kraal" : capital(forWhom(activity)) },
          { label: "Horario", value: hours(activity) },
          { label: "Lugar", value: activity.place },
          ...(terms ? [{ label: "Precio", value: money(terms.price) }] : []),
          ...(activity.organizer ? [{ label: "Organiza", value: activity.organizer }] : []),
        ]} />
        {canEdit && (
          <div className="-mx-4 -mb-4 flex divide-x divide-line border-t border-line *:flex-1 *:rounded-none">
            <Button asChild variant="ghost" size="sm" className="compact:min-h-button"><Link href={`/actividades/${activity.id}/editar`}>Editar</Link></Button>
            {terms && <Button variant="ghost" size="sm" className="compact:min-h-button" onClick={onPlaces}>Cambiar plazas</Button>}
          </div>
        )}
      </Section>
    </>
  );
}

/** By order of arrival mikraal offers them by itself, so there is nothing to press. */
function WaitingList({ activity, canManage, onOffer }: { activity: Activity; canManage: boolean; onOffer: (signup: Signup) => void }) {
  const line = inLine(activity), { terms } = activity;
  if (line.length === 0) return null;
  const free = (terms?.places ?? Infinity) - held(activity).length;
  const isTheirs = terms?.waitlist === "coordination";
  return (
    <Section level={2} title="Lista de espera" note={plural(line.length, "persona", "personas")}>
      <p className="text-small text-ink-soft">{!isTheirs ? "Las plazas libres se ofrecen solas, por orden de llegada." : free > 0 ? `Hay ${plural(free, "plaza libre", "plazas libres")}. Elige a quién ofrecerla.` : "Ahora no hay ninguna plaza libre."}</p>
      <ul className="flex flex-col divide-y divide-line">
        {line.map((signup) => (
          <li key={signup.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0 compact:py-2">
            <Avatar name={signup.name} />
            <span className="min-w-0 flex-1"><span className="block text-strong">{signup.name}</span><span className="block text-small text-ink-soft">{signup.status === "offered" ? "Ofrecida hasta el sáb 7 nov" : `Desde el ${dayNumber(signup.on)} ${monthName(signup.on)}`}</span></span>
            {isTheirs && canManage && signup.status === "waiting" && free > 0 && <Button variant="ghost" size="sm" className="-mr-button-sm-x" onClick={() => onOffer(signup)} aria-label={`Ofrecer plaza a ${signup.name}`}>Ofrecer plaza</Button>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Only for whoever can open them, and only whether there is one: apart from the table, where no health data goes. */
function HealthRecords({ activity }: { activity: Activity }) {
  const { sees } = useViewer();
  const theirs = placed(activity).filter((s) => !sees || s.section === sees), missing = theirs.filter((s) => s.health === "missing");
  return (
    <Section level={2} title="Fichas de salud" note={`${theirs.length - missing.length} de ${theirs.length}`}>
      {missing.length === 0 ? <p>Todas están rellenadas.</p> : <p>Sin rellenar: {missing.map((s) => s.name).join(", ")}.</p>}
      <p className="flex items-start gap-2 text-small text-ink-soft"><Lock aria-hidden="true" strokeWidth={1.75} className="h-lh w-icon-sm shrink-0" />Solo lo ve quien puede abrirlas. Lo que dicen está en la ficha de cada educando.</p>
    </Section>
  );
}

const About = ({ activity }: { activity: Activity }) => (
  <Section level={2} title={activity.kind === "council" ? "Lo que ve el kraal" : "Lo que ven las familias"}>
    {activity.description || activity.bring
      ? <Facts facts={[...(activity.description ? [{ label: "Qué haremos", value: activity.description }] : []), ...(activity.bring ? [{ label: "Qué llevar", value: activity.bring }] : [])]} />
      : <p>Solo el nombre, la fecha, el horario y el lugar.</p>}
    {activity.status === "published" && <p className="flex items-center gap-2 text-ink-soft"><Eye aria-hidden="true" strokeWidth={1.75} className="size-icon-sm shrink-0" />{activity.kind === "council" ? "Las familias no la ven." : "Está en su calendario. No lleva inscripción."}</p>}
  </Section>
);
