"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { allState, allToggled, inView, toggled } from "@/lib/selection";
import type { DataTableProps, RowInBrief, TableSelection } from "./DataTable";
import { SelectionDock } from "./SelectionDock";
import { StatusText } from "./StatusChip";
import { useTexts } from "./Texts";
import { Avatar } from "./ui/avatar";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";

/** What is pressed is everything around: the control grows over it, and its focus is seen there. */
const WHOLE =
  "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus";

/**
 * A table on a phone: one line for each row, that opens its record. To choose several there is a moment of its own, so
 * that nobody marks somebody when they wanted to open them.
 */
export function RowList<Row>({ label, rows, rowId, rowName, rowHref, inBrief, selection, footer, empty }: DataTableProps<Row>) {
  const t = useTexts();
  const ids = rows.map(rowId);
  const chosen = selection ? inView(selection.selected, ids) : [];
  const [isChoosing, setIsChoosing] = useState(chosen.length > 0);
  const mode = useRef<HTMLButtonElement>(null);
  // Once it is done there is nobody left to choose.
  if (selection?.done && isChoosing) setIsChoosing(false);

  const setMode = (next: boolean) => {
    selection?.onChange(new Set());
    setIsChoosing(next);
  };

  return (
    <>
      {rows.length === 0 && empty ? (
        empty
      ) : (
        <div data-slot="row-list" className="mb-(--dock) rounded-card border border-line bg-surface shadow-panel">
          {(footer || selection) && (
            <div className="flex min-h-control flex-wrap items-center justify-between border-b border-line pr-1">
              {selection && isChoosing ? <SelectAll ids={ids} selection={selection} /> : <p className="pl-4 text-small text-ink-soft">{footer}</p>}
              {selection && (
                <Button ref={mode} variant="ghost" size="sm" onClick={() => setMode(!isChoosing)} className="px-3">
                  {t(isChoosing ? "common.cancel" : "table.choose")}
                </Button>
              )}
            </div>
          )}
          <ul aria-label={label}>
            {rows.map((row) => {
              const id = rowId(row);
              return (
                <Item
                  key={id}
                  name={rowName(row)}
                  brief={inBrief(row)}
                  href={rowHref?.(row)}
                  choice={
                    selection && isChoosing
                      ? { isSelected: selection.selected.has(id), onToggle: () => selection.onChange(toggled(selection.selected, id)) }
                      : undefined
                  }
                />
              );
            })}
          </ul>
        </div>
      )}
      {selection && (
        <SelectionDock
          done={selection.done}
          choosing={
            isChoosing
              ? {
                  label: chosen.length === 0 ? t("table.nobody") : selection.countLabel(chosen.length),
                  actions: selection.actions(chosen, "primary"),
                  onLeave: (isKeyboard) => {
                    setMode(false);
                    // The button that was pressed goes away. Whoever uses a finger stays where they were in the list.
                    mode.current?.focus({ preventScroll: !isKeyboard });
                  },
                }
              : undefined
          }
        />
      )}
    </>
  );
}

function SelectAll({ ids, selection }: { ids: readonly string[]; selection: TableSelection }) {
  const t = useTexts();
  const labelId = useId();
  return (
    <span className="relative flex items-center pr-3 pl-3">
      <Checkbox
        aria-labelledby={labelId}
        checked={allState(selection.selected, ids)}
        onCheckedChange={() => selection.onChange(allToggled(selection.selected, ids))}
        className={WHOLE}
      />
      <span id={labelId} className="text-small">
        {t("table.selectAll")}
      </span>
    </span>
  );
}

interface ItemProps {
  name: string;
  brief: RowInBrief;
  href?: string;
  /** While choosing, the box takes the place of the initials and nothing else moves. */
  choice?: { isSelected: boolean; onToggle: () => void };
}

function Item({ name, brief: { isPerson, aside, details, statuses }, href, choice }: ItemProps) {
  const t = useTexts();
  return (
    <li
      // With the keyboard, the browser only brings into view the box or the name: the focus is drawn around the whole line.
      onFocus={({ target, currentTarget }) => target.matches(":focus-visible") && currentTarget.scrollIntoView({ block: "nearest" })}
      className={cn(
        "relative flex gap-3 border-t border-line py-3 pr-3 pl-4 transition-state first:border-t-0 has-[a:active]:bg-muted",
        choice?.isSelected && "bg-brand-soft",
      )}
    >
      {choice ? (
        <span className="flex size-avatar shrink-0 items-center justify-center">
          <Checkbox checked={choice.isSelected} aria-label={t("table.selectRow", { name })} onCheckedChange={choice.onToggle} className={WHOLE} />
        </span>
      ) : (
        isPerson && <Avatar name={name} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          {href && !choice ? (
            <Link href={href} className={cn("min-w-0 text-strong wrap-anywhere", WHOLE)}>
              {name}
            </Link>
          ) : (
            <span className="min-w-0 text-strong wrap-anywhere">{name}</span>
          )}
          {aside && <span className="text-small text-ink-soft">{aside}</span>}
        </span>
        {details.map(({ label, text }) => (
          <span key={text} className="text-small text-ink-soft wrap-anywhere">
            {label && <span className="sr-only">{label}: </span>}
            {text}
          </span>
        ))}
        {statuses.map((status) => (
          <StatusText key={status.label} {...status} />
        ))}
      </div>
      {href && <ChevronRight aria-hidden="true" strokeWidth={1.75} className={cn("size-icon-md shrink-0 self-center text-ink-soft", choice && "invisible")} />}
    </li>
  );
}
