"use client";

import { changeKind } from "@/lib/change";
import { useTexts } from "../Texts";
import { ComparisonTable } from "./ComparisonTable";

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

/** Values that are a line of text, compared one by one. */
export function ChangeComparison({ label, fields }: { label: string; fields: readonly ComparedField[] }) {
  return (
    <ComparisonTable
      label={label}
      rows={fields.map(({ before, current, proposed, ...field }) => {
        const kind = changeKind(current, proposed);
        return {
          ...field,
          kind,
          before: <Value text={before} />,
          current: <Value text={current} />,
          proposed: (
            <span className={kind === "same" ? undefined : "text-strong"}>
              <Value text={proposed} />
            </span>
          ),
        };
      })}
    />
  );
}

function Value({ text }: { text: string | undefined }) {
  const t = useTexts();
  return text?.trim() ? text : <span className="text-ink-soft">{t("change.empty")}</span>;
}
