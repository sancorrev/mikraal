"use client";

import { changeKind, type ChangeKind } from "@/lib/change";
import type { MessageKey } from "@/lib/i18n";
import { StatusChip } from "../StatusChip";
import { useTexts } from "../Texts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

export interface ComparedField {
  id: string;
  /** «Domicilio». */
  label: string;
  /** What whoever proposes it had in front, when it is known. */
  before?: string;
  /** The record changed after that: there are three values to look at. */
  isOvertaken?: boolean;
  current?: string;
  proposed?: string;
}

const WORDS: Readonly<Record<ChangeKind, MessageKey>> = {
  same: "change.same",
  changed: "change.changed",
  added: "change.added",
  removed: "change.removed",
};

/**
 * The current value and the proposed one, side by side. What changes is marked with a word, not only with colour.
 * If something changed meanwhile, what the family saw goes first, in a column of its own.
 */
export function ChangeComparison({ label, fields }: { label: string; fields: readonly ComparedField[] }) {
  const t = useTexts();
  const hasThree = fields.some(({ isOvertaken }) => isOvertaken);
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("change.field")}</TableHead>
          {hasThree && <TableHead>{t("change.before")}</TableHead>}
          <TableHead>{t("change.current")}</TableHead>
          <TableHead>{t("change.proposed")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="flex flex-col gap-2">
        {fields.map(({ id, label: name, before, isOvertaken, current, proposed }) => {
          const kind = changeKind(current, proposed);
          const word = t(WORDS[kind]);
          return (
            <TableRow key={id} className="p-2 tablet:p-0">
              <TableCell className="tablet:py-3 tablet:align-top">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-strong">{name}</span>
                  {kind === "same" ? (
                    <span className="text-small text-ink-soft">{word}</span>
                  ) : (
                    <StatusChip kind="action" label={word} />
                  )}
                  {isOvertaken && <StatusChip kind="note" label={t("change.meanwhile")} />}
                </span>
              </TableCell>
              {hasThree && (
                <TableCell label={t("change.before")} className="tablet:py-3 tablet:align-top">
                  <Value text={before} />
                </TableCell>
              )}
              <TableCell label={t("change.current")} className="tablet:py-3 tablet:align-top">
                <Value text={current} />
              </TableCell>
              <TableCell label={t("change.proposed")} className="tablet:py-3 tablet:align-top">
                <span className={kind === "same" ? undefined : "text-strong"}>
                  <Value text={proposed} />
                </span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Value({ text }: { text: string | undefined }) {
  const t = useTexts();
  return text?.trim() ? text : <span className="text-ink-soft">{t("change.empty")}</span>;
}
