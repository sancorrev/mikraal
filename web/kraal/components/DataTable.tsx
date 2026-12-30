"use client";

import { ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef } from "react";
import { allState, allToggled, inView, toggled, type Selection } from "@/lib/selection";
import { cn } from "@/lib/cn";
import { useIsPhone } from "@/lib/use-is-phone";
import { DoneNotice } from "./DoneNotice";
import { RowList } from "./RowList";
import type { SelectionDone } from "./SelectionDock";
import type { Status } from "./StatusChip";
import { useTexts } from "./Texts";
import { Button, type ButtonProps } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

export interface Column<Row> {
  id: string;
  header: string;
  /** The least it needs, in rem: with bigger text the column grows too, and the table scrolls instead of overlapping. */
  width: number;
  cell: (row: Row) => React.ReactNode;
}

export interface TableSelection {
  selected: Selection;
  onChange: (selection: Selection) => void;
  /** «3 educandos seleccionados». */
  countLabel: (count: number) => string;
  /**
   * What can be done with the ids that are selected and in view; on a phone there may be none yet, and nothing can be
   * done. `main` is how the first action is drawn.
   */
  actions: (ids: readonly string[], main: ButtonProps["variant"]) => React.ReactNode;
  /** What has just been done with them, until something else is chosen. */
  done?: SelectionDone;
}

/** A row on a phone, where there are no headers: each thing is said whole, and only what matters to find or decide. */
export interface RowInBrief {
  /** What it is found by, at the left: the initials of a person, the day of an activity. A box takes its place while choosing. */
  lead?: React.ReactNode;
  /** One word next to the name: «Tropa». */
  aside?: string;
  /** One line each. `label` is what screen readers need to know what it is. */
  details: readonly { label?: string; text: string }[];
  /** What asks for something. If there is nothing, that it is settled. */
  statuses: readonly Status[];
}

export interface DataTableProps<Row> {
  /** What the table is, for screen readers. */
  label: string;
  rows: readonly Row[];
  columns: readonly Column<Row>[];
  rowId: (row: Row) => string;
  /** How a row is called: «Lucía Herrero». */
  rowName: (row: Row) => string;
  /** Opens the row's record. */
  rowHref?: (row: Row) => string;
  /** On a phone it is a list. */
  inBrief: (row: Row) => RowInBrief;
  selection?: TableSelection;
  /** «8 educandos». */
  footer?: React.ReactNode;
  /** Instead, when no row is left. */
  empty?: React.ReactNode;
}

/** Of the columns with only a control, in `rem`: what a finger needs, and less with a mouse. */
const CONTROL_WIDTH = 3.5;
const CONTROL_COLUMN = "w-14 compact:w-11";

/** Never for health data: not even that there is any (guia-web-kraal.md, «Datos de salud»). */
export function DataTable<Row>(props: DataTableProps<Row>) {
  const isPhone = useIsPhone();
  if (isPhone) return <RowList {...props} />;
  return (
    <>
      {props.selection && <DoneNotice text={props.selection.done?.text} />}
      {props.rows.length === 0 && props.empty ? props.empty : <WideTable {...props} />}
    </>
  );
}

function WideTable<Row>({
  label,
  rows,
  columns,
  rowId,
  rowName,
  rowHref,
  selection,
  footer,
}: DataTableProps<Row>) {
  const t = useTexts();
  const labelId = useId();
  const ids = rows.map(rowId);
  const controls = (selection ? 1 : 0) + (rowHref ? 1 : 0);
  const minWidth = columns.reduce((sum, c) => sum + c.width, controls * CONTROL_WIDTH);

  const isChoosing = selection !== undefined && inView(selection.selected, ids).length > 0;

  return (
    <div data-slot="data-table" className="relative rounded-card border border-line bg-surface shadow-panel">
      <span id={labelId} className="sr-only">
        {label}
      </span>
      {selection && <SelectionBar ids={ids} selection={selection} />}
      {/* It can be scrolled with the keyboard when it does not fit. */}
      <div role="region" aria-labelledby={labelId} tabIndex={0} className={cn("relative overflow-x-auto rounded-b-card", !isChoosing && "rounded-t-card")}>
        <Table
          aria-labelledby={labelId}
          style={{ "--table-min": `${minWidth}rem` } as React.CSSProperties}
          className="min-w-(--table-min)"
        >
          <colgroup>
            {selection && <col className={CONTROL_COLUMN} />}
            {columns.map((c) => (
              <col key={c.id} style={{ width: `${(c.width / minWidth) * 100}%` }} />
            ))}
            {rowHref && <col className={CONTROL_COLUMN} />}
          </colgroup>
          {/* While choosing, the bar of the selection is in its place; screen readers still have it. */}
          <TableHeader className={isChoosing ? "tablet:sr-only" : undefined}>
            <TableRow>
              {selection && (
                <TableHead>
                  <span className="sr-only">{t("table.select")}</span>
                </TableHead>
              )}
              {columns.map((c) => (
                <TableHead key={c.id}>{c.header}</TableHead>
              ))}
              {rowHref && (
                <TableHead>
                  <span className="sr-only">{t("table.open")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const id = rowId(row);
              const isSelected = selection?.selected.has(id) ?? false;
              return (
                <TableRow key={id} data-selected={isSelected}>
                  {selection && (
                    <TableCell className="px-1 py-0">
                      <Checkbox
                        checked={isSelected}
                        aria-label={t("table.selectRow", { name: rowName(row) })}
                        onCheckedChange={() => selection.onChange(toggled(selection.selected, id))}
                      />
                    </TableCell>
                  )}
                  {columns.map((c) => (
                    <TableCell key={c.id}>{c.cell(row)}</TableCell>
                  ))}
                  {rowHref && (
                    <TableCell className="px-1 py-0 text-right">
                      <Button asChild variant="ghost" size="icon" className="text-ink-soft hover:text-ink">
                        <Link href={rowHref(row)} aria-label={`${t("table.open")} ${rowName(row)}`}>
                          <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
                        </Link>
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {footer && <div className="border-t border-line px-3 py-2 text-small text-ink-soft">{footer}</div>}
    </div>
  );
}

/**
 * «Select all», over the first column of the header, and what can be done with the selection, that takes the place of
 * the header: nothing moves when somebody starts choosing.
 */
function SelectionBar({ ids, selection }: { ids: readonly string[]; selection: TableSelection }) {
  const t = useTexts();
  const all = useRef<HTMLButtonElement>(null);
  const labelId = useId();
  const chosen = inView(selection.selected, ids);
  const isChoosing = chosen.length > 0;
  const clear = () => {
    selection.onChange(new Set());
    // The bar disappears with the button that was pressed: the focus stays in the table.
    all.current?.focus();
  };
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-1 rounded-t-card px-1",
        isChoosing ? "bg-brand-soft" : "absolute top-0 left-0 z-10 bg-surface",
      )}
    >
      <Checkbox
        ref={all}
        aria-labelledby={labelId}
        checked={allState(selection.selected, ids)}
        onCheckedChange={() => selection.onChange(allToggled(selection.selected, ids))}
      />
      <span id={labelId} className="sr-only">
        {t("table.selectAll")}
      </span>
      <p role="status" className="sr-only">
        {isChoosing && selection.countLabel(chosen.length)}
      </p>
      {isChoosing && (
        <div role="group" aria-label={t("table.bulk")} className="flex flex-1 flex-wrap items-center gap-2 px-3">
          <span className="mr-2 text-small-strong">{selection.countLabel(chosen.length)}</span>
          {selection.actions(chosen, "quiet")}
          <Button variant="ghost" size="icon-sm" aria-label={t("table.clear")} onClick={clear} className="ml-auto">
            <X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          </Button>
        </div>
      )}
    </div>
  );
}
