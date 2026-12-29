"use client";

import type { ChangeKind } from "@/lib/change";
import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";
import { StatusChip } from "../StatusChip";
import { useTexts } from "../Texts";

export interface ComparedRow {
  id: string;
  /** «Domicilio». */
  label: string;
  kind: ChangeKind;
  /** What whoever proposes it had in front, when it is known. */
  before?: React.ReactNode;
  /** The record changed after that: there are three values to look at. */
  isOvertaken?: boolean;
  current: React.ReactNode;
  proposed: React.ReactNode;
}

const WORDS: Readonly<Record<ChangeKind, MessageKey>> = {
  same: "change.same",
  changed: "change.changed",
  added: "change.added",
  removed: "change.removed",
};

/**
 * Three ways, by the room there is and not by the window: a list of values with their names, as on a phone; the name over
 * its values, in columns; and one column for each thing.
 */
const COLUMNS = {
  two: { row: "grid-cols-2 @min-[30rem]:grid-cols-3", name: "col-span-full @min-[30rem]:col-span-1", nameHead: "sr-only @min-[30rem]:not-sr-only" },
  three: { row: "grid-cols-3 @min-[36rem]:grid-cols-4", name: "col-span-full @min-[36rem]:col-span-1", nameHead: "sr-only @min-[36rem]:not-sr-only" },
} as const;

/**
 * The current value and the proposed one, side by side. What changes is said with a word, and weighs more than the rest.
 * If something changed meanwhile, what the family saw goes first, in a column of its own. Changing `display` takes the
 * table's meaning away from screen readers in some browsers, so every part says its role.
 */
export function ComparisonTable({ label, rows }: { label: string; rows: readonly ComparedRow[] }) {
  const t = useTexts();
  const hasThree = rows.some(({ isOvertaken }) => isOvertaken);
  const columns = COLUMNS[hasThree ? "three" : "two"];
  const values = [
    ...(hasThree ? [{ id: "before", label: t("change.before") } as const] : []),
    { id: "current", label: t("change.current") } as const,
    { id: "proposed", label: t("change.proposed") } as const,
  ];
  return (
    <div className="@container">
      <table role="table" aria-label={label} className="block w-full text-left">
        <thead role="rowgroup" className="sr-only tablet:@min-[20rem]:not-sr-only tablet:@min-[20rem]:block">
          <tr role="row" className={cn("grid items-end gap-x-4 pb-2", columns.row)}>
            <th role="columnheader" scope="col" className={cn("text-label text-ink-soft", columns.nameHead)}>{t("change.field")}</th>
            {values.map((column) => (
              <th key={column.id} role="columnheader" scope="col" className="text-label text-ink-soft">{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block">
          {rows.map(({ id, label: name, kind, isOvertaken, ...content }) => (
            <tr
              key={id}
              role="row"
              className={cn("block gap-x-4 border-t border-line py-2 first:border-t-0 tablet:@min-[20rem]:grid tablet:@min-[20rem]:first:border-t", columns.row)}
            >
              <td role="cell" className={cn("block py-1", columns.name)}>
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-strong">{name}</span>
                  <span className={kind === "same" ? "text-small text-ink-soft" : "rounded-control bg-muted px-2 text-chip"}>{t(WORDS[kind])}</span>
                  {/* The only one that asks for something: to look at the three values before answering. */}
                  {isOvertaken && <StatusChip kind="action" label={t("change.meanwhile")} />}
                </span>
              </td>
              {values.map((column) => (
                <td key={column.id} role="cell" className="block min-w-0 py-1 wrap-anywhere">
                  {/* Screen readers already get it from the header. */}
                  <span aria-hidden="true" className="block text-label text-ink-soft tablet:@min-[20rem]:hidden">
                    {column.label}
                  </span>
                  {content[column.id]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
