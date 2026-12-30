"use client";

import { FolderOpen } from "lucide-react";
import { useState } from "react";
import type { Choice } from "@/lib/choices";
import { NEW_TYPE, typeHref } from "@/lib/document-types/routes";
import type { DocumentType } from "@/lib/document-types/types";
import { managesFamilies } from "@/lib/workspace/offers";
import { DataTable, type Column, type RowInBrief } from "../DataTable";
import { FilterToggle } from "../FilterToggle";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Card } from "../ui/card";
import { isSigned, sectionsText, typeStatus } from "./texts";
import { useTypes } from "./use-types";

/** What the group asks the families for. The archived ones, apart. */
export function TypesPage() {
  const t = useTexts();
  const [resource, reload] = useTypes();
  const { workspace } = useFrame();
  const manages = managesFamilies(workspace);
  return (
    <KraalPage title={t("nav.documents")} action={manages ? { label: t("types.new"), href: NEW_TYPE } : undefined}>
      <p className="text-ink-soft">{t(manages ? "types.intro" : "types.readOnly")}</p>
      <ResourceView resource={resource} onRetry={reload}>
        {({ types, sections }) => <Types types={types} sections={sections} />}
      </ResourceView>
    </KraalPage>
  );
}

type Shelf = "used" | "archived";

function Types({ types, sections }: { types: readonly DocumentType[]; sections: readonly Choice[] }) {
  const t = useTexts();
  const [chosen, setChosen] = useState<Shelf>("used");
  const on = (shelf: Shelf) => types.filter(({ archived }) => archived === (shelf === "archived"));
  const archived = on("archived");
  // Once the last one is used again there is nothing apart.
  const shelf = archived.length > 0 ? chosen : "used";
  const rows = on(shelf);
  return (
    <div className="flex flex-col gap-4">
      {archived.length > 0 && (
        <Toolbar>
          <FilterToggle label={t("types.archived.only")} count={archived.length} isOn={shelf === "archived"} onChange={(isOn) => setChosen(isOn ? "archived" : "used")} />
        </Toolbar>
      )}
      {rows.length === 0 ? (
        <Card>
          <StateMessage icon={FolderOpen} title={t("types.empty.title")} text={t("types.empty.text")} />
        </Card>
      ) : (
        <DataTable
          label={t(`types.list.${shelf}`)}
          rows={rows}
          columns={columns(t, sections)}
          rowId={({ id }) => id}
          rowName={({ name }) => name}
          rowHref={({ id }) => typeHref(id)}
          inBrief={(type) => inBrief(t, type, sections)}
        />
      )}
    </div>
  );
}

/** «Se entrega · Médico». */
const kindOf = (t: ReturnType<typeof useTexts>, { documentClass, category }: DocumentType) =>
  [t(`types.class.${documentClass}`), category === "medical" && t("types.category.medical")].filter(Boolean).join(" · ");

/** Who reviews it is in its record. */
const inBrief = (t: ReturnType<typeof useTexts>, type: DocumentType, sections: readonly Choice[]): RowInBrief => ({
  aside: type.mandatory ? t("types.mandatory") : undefined,
  details: [{ text: kindOf(t, type) }, { label: t("types.for"), text: sectionsText(t, type.appliesTo, sections) }],
  statuses: [typeStatus(t, type)],
});

const columns = (t: ReturnType<typeof useTexts>, sections: readonly Choice[]): Column<DocumentType>[] => [
  {
    id: "name",
    header: t("types.name"),
    width: 14,
    cell: (type) => (
      <span className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-strong">{type.name}</span>
        <span className="text-small text-ink-soft">{kindOf(t, type)}</span>
      </span>
    ),
  },
  {
    id: "sections",
    header: t("types.for"),
    width: 9,
    cell: ({ appliesTo }) => <span className="block text-small">{sectionsText(t, appliesTo, sections)}</span>,
  },
  {
    id: "mandatory",
    header: t("types.mandatory"),
    width: 7,
    cell: ({ mandatory }) => <span className="block text-small">{t(mandatory ? "common.yes" : "common.no")}</span>,
  },
  {
    id: "reviewer",
    header: t("types.reviewer"),
    width: 10,
    cell: (type) => <span className="block text-small">{t(isSigned(type) ? "types.reviewer.nobody" : `types.reviewer.${type.reviewer}`)}</span>,
  },
  {
    id: "state",
    header: t("types.state"),
    width: 13,
    cell: (type) => <StatusChip {...typeStatus(t, type)} />,
  },
];
