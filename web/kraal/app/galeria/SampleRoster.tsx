"use client";

import { useMemo, useState } from "react";
import { DataTable, type Column, type RowInBrief } from "@/components/DataTable";
import { FilterSelect } from "@/components/FilterSelect";
import { StatusChip } from "@/components/StatusChip";
import { Toolbar } from "@/components/Toolbar";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { Selection } from "@/lib/selection";
import { SAMPLE_MEMBERS, type SampleMember } from "./samples";

const COLUMNS: readonly Column<SampleMember>[] = [
  {
    id: "member",
    header: "Educando",
    width: 11.5,
    cell: ({ name, age }) => (
      <span className="flex items-center gap-3">
        <Avatar name={name} />
        <span className="flex flex-col">
          <span className="text-strong">{name}</span>
          <span className="text-small text-ink-soft">{age}</span>
        </span>
      </span>
    ),
  },
  { id: "section", header: "Sección", width: 6, cell: ({ section }) => <span className="block text-small">{section}</span> },
  { id: "guardians", header: "Tutores", width: 8, cell: ({ guardians }) => <span className="block text-small">{guardians}</span> },
  { id: "documents", header: "Documentación", width: 11.5, cell: ({ documents }) => <StatusChip {...documents} /> },
  { id: "app", header: "App de familias", width: 11, cell: ({ app }) => <StatusChip {...app} /> },
];

const inBrief = ({ name, section, guardians, documents, app }: SampleMember): RowInBrief => {
  const asks = [documents, app].filter(({ kind }) => kind !== "done");
  return { lead: <Avatar name={name} />, aside: section, details: [{ label: "Tutores", text: guardians }], statuses: asks.length > 0 ? asks : [documents] };
};

const ALL = "Todas";
const SECTIONS = ["Castores", "Manada", "Tropa", "Esculta", "Clan"] as const;
const inSection = (section: string) => SAMPLE_MEMBERS.filter((m) => section === ALL || m.section === section);

/** The table with filters and selection, as the roster will use it. */
export function SampleRoster({ initial = [] }: { initial?: readonly string[] }) {
  const [section, setSection] = useState<string>(ALL);
  const [selected, setSelected] = useState<Selection>(() => new Set(initial));
  const rows = useMemo(() => inSection(section), [section]);
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <FilterSelect
          label="Sección"
          every={ALL}
          options={[{ id: ALL, label: ALL }, ...SECTIONS.map((s) => ({ id: s as string, label: s, count: inSection(s).length }))]}
          value={section}
          onChange={setSection}
        />
      </Toolbar>
      <DataTable
        label="Educandos"
        rows={rows}
        columns={COLUMNS}
        rowId={(m) => m.id}
        rowName={(m) => m.name}
        rowHref={(m) => `/galeria/marco/censo?ficha=${m.id}`}
        inBrief={inBrief}
        selection={{
          selected,
          onChange: setSelected,
          countLabel: (count) => (count === 1 ? "1 educando seleccionado" : `${count} educandos seleccionados`),
          actions: (ids, main) => (
            <>
              <Button size="sm" variant={main} aria-disabled={ids.length === 0}>Pedir documento</Button>
              <Button size="sm" aria-disabled={ids.length === 0}>Enviar aviso</Button>
            </>
          ),
        }}
        footer={rows.length === 1 ? "1 educando" : `${rows.length} educandos`}
      />
    </div>
  );
}
