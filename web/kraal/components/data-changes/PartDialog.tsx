"use client";

import { CircleAlert } from "lucide-react";
import { useId, useRef, useState } from "react";
import { isRejected, partGap, partOf, REASON_LENGTH, withDecision, type PartGap, type Rejections } from "@/lib/data-changes/decisions";
import type { DataField, FieldDecision } from "@/lib/data-changes/types";
import { CheckboxRow } from "../CheckboxRow";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";

interface ProposedField {
  field: DataField;
  /** «Domicilio». */
  name: string;
  /** What the family proposes, as it is read. */
  value: string;
}

interface PartDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  fields: readonly ProposedField[];
  onConfirm: (decisions: FieldDecision[]) => Promise<void>;
  onOvertaken: (what: string) => void;
}

/** Approves a part: field by field, with a reason the family reads for each one that is not. */
export function PartDialog({ isOpen, onOpenChange, ...form }: PartDialogProps) {
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <PartForm {...form} onDone={() => onOpenChange(false)} />
    </ReviewDialog>
  );
}

type PartFormProps = Omit<PartDialogProps, "isOpen" | "onOpenChange"> & { onDone: () => void };

function PartForm({ fields, onConfirm, ...form }: PartFormProps) {
  const t = useTexts();
  const gapId = useId();
  const reasons = useRef<Partial<Record<DataField, HTMLTextAreaElement | null>>>({});
  const [rejections, setRejections] = useState<Rejections>({});
  const [gap, setGap] = useState<PartGap>();
  const change = (next: Rejections) => {
    setRejections(next);
    setGap(undefined);
  };

  function confirm() {
    const ids = fields.map(({ field }) => field);
    const missing = partGap(ids, rejections);
    setGap(missing);
    if (!missing) return onConfirm(partOf(ids, rejections));
    if (missing.kind === "no-reason") reasons.current[missing.field]?.focus();
  }
  const isUnbalanced = gap !== undefined && gap.kind !== "no-reason";

  return (
    <DecisionForm {...form} description={t("dataChanges.part.text")} confirmLabel={t("change.adjust")} onConfirm={confirm}>
      <ul className="flex flex-col gap-3">
        {fields.map(({ field, name, value }) => (
          <li key={field} className="flex flex-col gap-3 rounded-card bg-muted p-3">
            <CheckboxRow
              label={t("dataChanges.part.approve", { field: name, value })}
              isChecked={!isRejected(rejections, field)}
              describedBy={isUnbalanced ? gapId : undefined}
              onChange={(isApproved) => change(withDecision(rejections, field, isApproved))}
            />
            {isRejected(rejections, field) && (
              <div className="px-2 pb-2 [--muted:var(--surface)]">
                <MessageField
                  fieldRef={(element) => void (reasons.current[field] = element)}
                  label={t("dataChanges.part.reason", { field: name })}
                  value={rejections[field] ?? ""}
                  maxLength={REASON_LENGTH}
                  isRequired
                  audience={t("reason.familyReads")}
                  missing={gap?.kind === "no-reason" && gap.field === field ? t("reason.missing") : undefined}
                  onChange={(reason) => change({ ...rejections, [field]: reason })}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {isUnbalanced && (
        <p id={gapId} role="alert" className="flex items-center gap-2">
          <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {t(`dataChanges.part.${gap.kind}`)}
        </p>
      )}
    </DecisionForm>
  );
}
