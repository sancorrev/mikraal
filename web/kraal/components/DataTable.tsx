"use client";

import { ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef } from "react";
import { allState, allToggled, inView, toggled, type Selection } from "@/lib/selection";
import { cn } from "@/lib/cn";
import { useTexts } from "./Texts";
import { Button } from "./ui/button";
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
  /** The actions of the bar, for the ids that are selected and in view. */
  actions: (ids: readonly string[]) => React.ReactNode;
}

interface DataTableProps<Row> {
  /** What the table is, for screen readers. */
  label: string;
  rows: readonly Row[];
  columns: readonly Column<Row>[];
  rowId: (row: Row) => string;
  /** How a row is called: «Lucía Herrero». */
  rowName: (row: Row) => string;
  /** Opens the row's record. */
  rowHref?: (row: Row) => string;
  selection?: TableSelection;
  /** «8 educandos». */
  footer?: React.ReactNode;
}

/** Of the columns with only a control, in `rem`: what a finger needs, and less with a mouse. */
const CONTROL_WIDTH = 3.5;
const CONTROL_COLUMN = "w-14 compact:w-11";

/** Never for health data: not even that there is any (guia-web-kraal.md, «Datos de salud»). */
export function DataTable<Row>({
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
          className="tablet:min-w-(--table-min)"
        >
          <colgroup className="hidden tablet:table-column-group">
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
                <TableRow key={id} data-selected={isSelected} className="py-2 tablet:py-0">
                  {selection && (
                    <TableCell className="absolute top-1 right-1 p-0 tablet:static tablet:px-1 tablet:py-0">
                      <Checkbox
                        checked={isSelected}
                        aria-label={t("table.selectRow", { name: rowName(row) })}
                        onCheckedChange={() => selection.onChange(toggled(selection.selected, id))}
                      />
                    </TableCell>
                  )}
                  {columns.map((c, i) => (
                    <TableCell key={c.id} label={i === 0 ? undefined : c.header} className={i === 0 ? "pr-12 tablet:pr-3" : undefined}>
                      {c.cell(row)}
                    </TableCell>
                  ))}
                  {rowHref && (
                    <TableCell className="tablet:px-1 tablet:py-0 tablet:text-right">
                      <Button asChild variant="ghost" className="w-full text-ink-soft hover:text-ink tablet:size-control tablet:p-0">
                        <Link href={rowHref(row)} aria-label={`${t("table.open")} ${rowName(row)}`}>
                          <span aria-hidden="true" className="tablet:hidden">
                            {t("table.open")}
                          </span>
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
 * the header: nothing moves when somebody starts choosing. On a phone, where there is no header, a line of its own.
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
        "flex flex-wrap items-center gap-x-1 rounded-t-card border-b border-line px-1 tablet:border-b-0",
        isChoosing ? "bg-brand-soft" : "bg-surface tablet:absolute tablet:top-0 tablet:left-0 tablet:z-10",
      )}
    >
      <Checkbox
        ref={all}
        aria-labelledby={labelId}
        checked={allState(selection.selected, ids)}
        onCheckedChange={() => selection.onChange(allToggled(selection.selected, ids))}
      />
      <span id={labelId} className="text-small tablet:sr-only">
        {t("table.selectAll")}
      </span>
      <p role="status" className="sr-only">
        {isChoosing && selection.countLabel(chosen.length)}
      </p>
      {isChoosing && (
        <div role="group" aria-label={t("table.bulk")} className="flex w-full flex-wrap items-center gap-2 p-2 tablet:w-auto tablet:flex-1 tablet:px-3 tablet:py-0">
          <span className="mr-2 text-small-strong">{selection.countLabel(chosen.length)}</span>
          {selection.actions(chosen)}
          <Button variant="ghost" size="icon-sm" aria-label={t("table.clear")} onClick={clear} className="ml-auto">
            <X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          </Button>
        </div>
      )}
    </div>
  );
}
