"use client";

import { CalendarDays, Plus, Search } from "lucide-react";
import { useState } from "react";
import { DataTable, type Column } from "@/components/DataTable";
import { FilterChips } from "@/components/FilterChips";
import { KraalPage } from "@/components/frame/KraalPage";
import { Meter } from "@/components/Meter";
import { SearchField } from "@/components/SearchField";
import { StateMessage } from "@/components/states/StateMessage";
import { StatusChip } from "@/components/StatusChip";
import { Toolbar, ToolbarDivider } from "@/components/Toolbar";
import { Card } from "@/components/ui/card";
import { dayNumber, daysBetween, forWhom, howItGoes, inLine, KINDS, monthName, placed, plural, SECTIONS, shortDay, TODAY, useActivities, useViewer, weekday, type Activity } from "./data";

type Which = "next" | "drafts" | "past";
const EVERY = "every";

/** What is coming, by date. Whoever prepares them also has the drafts. */
export function ActivitiesPage() {
  const { canManage, sees } = useViewer();
  const [which, setWhich] = useState<Which>("next");
  const [section, setSection] = useState(EVERY);
  const [written, setWritten] = useState("");
  const all = useActivities().filter((a) => (canManage || a.status !== "draft") && (!sees || a.sections.length === 0 || a.sections.includes(sees)));
  const of = (state: Which) => all.filter((a) => (state === "drafts" ? a.status === "draft" : a.status !== "draft" && (state === "past") === a.to < TODAY));
  const shown = of(which)
    .filter((a) => (section === EVERY || a.sections.length === 0 || a.sections.includes(section)) && a.title.toLowerCase().includes(written.trim().toLowerCase()))
    .sort((a, b) => a.from.localeCompare(b.from));
  return (
    <KraalPage title="Actividades" action={canManage ? { label: "Nueva actividad", icon: Plus, href: "/actividades/nueva" } : undefined}>
      <div className="flex flex-col gap-4 compact:gap-3">
        <Toolbar>
          <SearchField label="Buscar una actividad" value={written} onChange={setWritten} className="compact:w-sidebar-width" />
          <FilterChips
            label="Cuáles"
            options={[
              { id: "next", label: "Próximas", count: of("next").length },
              ...(canManage ? [{ id: "drafts" as const, label: "Borradores", count: of("drafts").length }] : []),
              { id: "past", label: "Pasadas" },
            ]}
            value={which}
            onChange={setWhich}
          />
          {!sees && (
            <>
              <ToolbarDivider />
              <FilterChips label="Sección" options={[{ id: EVERY, label: "Todas las secciones" }, ...SECTIONS.map((name) => ({ id: name, label: name }))]} value={section} onChange={setSection} />
            </>
          )}
        </Toolbar>
        {shown.length === 0 ? (
          <Card>
            {written || section !== EVERY
              ? <StateMessage icon={Search} title="No hay ninguna así" text="Prueba con otro nombre o con otra sección." />
              : <StateMessage icon={CalendarDays} title={which === "past" ? "Todavía no hay ninguna pasada" : "No hay ninguna a la vista"} text="Cuando se publique una, saldrá aquí por su fecha." />}
          </Card>
        ) : (
          <DataTable label="Actividades por fecha" rows={shown} columns={columns(canManage)} rowId={({ id }) => id} rowName={({ title }) => title} rowHref={({ id, status }) => `/actividades/${id}${status === "draft" ? "/editar" : ""}`} footer={plural(shown.length, "actividad", "actividades")} />
        )}
      </div>
    </KraalPage>
  );
}

const NOTHING = <span className="text-ink-soft"><span aria-hidden="true">–</span><span className="sr-only">No tiene</span></span>;

/** The day is the anchor, as in the calendar of the families. */
export function DateCell({ from, to }: Activity) {
  const days = daysBetween(from, to) + 1;
  return (
    <span className="flex items-center gap-3 py-1">
      <span className="min-w-8 text-title tabular-nums">{dayNumber(from)}</span>
      <span className="min-w-[3.5rem] text-small">
        <span className="block">{weekday(from)}, {monthName(from)}</span>
        {days > 1 && <span className="block text-ink-soft">{days} días</span>}
      </span>
    </span>
  );
}

function PlacesCell({ activity }: { activity: Activity }) {
  const { terms, status } = activity;
  if (!terms || status === "cancelled") return status === "cancelled" ? NOTHING : <span className="text-ink-soft">Sin inscripción</span>;
  const taken = placed(activity).length, line = inLine(activity).filter((s) => s.status === "waiting").length;
  return (
    <span className="flex max-w-48 flex-col gap-1 py-1">
      <span className="flex flex-wrap justify-between gap-x-3 tabular-nums">
        <span>{terms.places ? `${taken} de ${terms.places}` : taken}</span>
        {line > 0 && <span className="text-ink-soft">{line} en espera</span>}
      </span>
      {terms.places && <Meter value={taken} max={terms.places} />}
    </span>
  );
}

const columns = (canManage: boolean): Column<Activity>[] => [
  { id: "date", header: "Fecha", width: 8, cell: (a) => <DateCell {...a} /> },
  { id: "title", header: "Actividad", width: 16, cell: (a) => <><span className="block text-strong">{a.title}</span><span className="block text-small text-ink-soft">{KINDS[a.kind]}, {a.kind === "council" ? "solo el kraal" : forWhom(a)}</span></> },
  { id: "until", header: "Plazo", width: 8, cell: ({ terms, status }) => (terms?.until && status === "published" ? `Hasta el ${shortDay(terms.until)}` : NOTHING) },
  { id: "places", header: "Plazas", width: 11, cell: (a) => <PlacesCell activity={a} /> },
  { id: "state", header: "Cómo va", width: 11, cell: (a) => { const state = howItGoes(a, canManage); return state ? <StatusChip {...state} /> : NOTHING; } },
];
