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
  current?: string;
  proposed?: string;
}

const WORDS: Readonly<Record<ChangeKind, MessageKey>> = {
  same: "change.same",
  changed: "change.changed",
  added: "change.added",
  removed: "change.removed",
};

/** The current value and the proposed one, side by side. What changes is marked with a word, not only with colour. */
export function ChangeComparison({ label, fields }: { label: string; fields: readonly ComparedField[] }) {
  const t = useTexts();
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("change.field")}</TableHead>
          <TableHead>{t("change.current")}</TableHead>
          <TableHead>{t("change.proposed")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="flex flex-col gap-2">
        {fields.map(({ id, label: name, current, proposed }) => {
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
                </span>
              </TableCell>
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
