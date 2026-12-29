"use client";

import { CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { adjustmentGap, adjustmentOf, startingAdjustment, type AdjustmentGap } from "@/lib/documents/adjustment";
import type { Adjustment, DocumentContent } from "@/lib/documents/types";
import { toggled } from "@/lib/selection";
import { CheckboxRow } from "../CheckboxRow";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";

interface AdjustDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  submitted: DocumentContent;
  onConfirm: (adjustment: Adjustment) => Promise<void>;
  onOvertaken: (what: string) => void;
}

/** Approves with corrections: which files stay and until when it is valid. The family sees what has changed. */
export function AdjustDialog({ isOpen, onOpenChange, ...form }: AdjustDialogProps) {
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <AdjustForm {...form} onDone={() => onOpenChange(false)} />
    </ReviewDialog>
  );
}

const MESSAGE_LENGTH = 1000;

type AdjustFormProps = Omit<AdjustDialogProps, "isOpen" | "onOpenChange"> & { onDone: () => void };

function AdjustForm({ title, submitted, onConfirm, onDone, onOvertaken }: AdjustFormProps) {
  const t = useTexts();
  const id = useId();
  const [draft, setDraft] = useState(() => startingAdjustment(submitted));
  const [gap, setGap] = useState<AdjustmentGap>();
  const change = (part: Partial<typeof draft>) => {
    setDraft((before) => ({ ...before, ...part }));
    setGap(undefined);
  };

  function confirm() {
    const missing = adjustmentGap(submitted, draft);
    setGap(missing);
    return missing ? undefined : onConfirm(adjustmentOf(submitted, draft));
  }

  return (
    <DecisionForm
      title={title}
      description={t("documents.adjust.text")}
      confirmLabel={t("change.adjust")}
      onConfirm={confirm}
      onDone={onDone}
      onOvertaken={onOvertaken}
    >
      {submitted.expiresOn && (
        <Field>
          <FieldLabel htmlFor={id}>{t("documents.expiresOn")}</FieldLabel>
          <Input
            id={id}
            type="date"
            required
            value={draft.expiresOn}
            aria-invalid={gap === "no-date" || undefined}
            aria-describedby={gap ? `${id}-gap` : undefined}
            onChange={(event) => change({ expiresOn: event.target.value })}
          />
        </Field>
      )}
      {submitted.files.length > 1 && (
        <fieldset className="min-w-0 border-t border-line pt-4 compact:pt-3">
          <legend className="float-left text-strong">{t("documents.adjust.files")}</legend>
          <div className="clear-both">
            {submitted.files.map((file) => (
              <CheckboxRow
                key={file.id}
                label={file.name}
                isChecked={draft.kept.has(file.id)}
                describedBy={gap ? `${id}-gap` : undefined}
                onChange={() => change({ kept: toggled(draft.kept, file.id) })}
              />
            ))}
          </div>
        </fieldset>
      )}
      <MessageField
        label={t("documents.adjust.message")}
        audience={t("reason.familyReads")}
        value={draft.familyMessage}
        maxLength={MESSAGE_LENGTH}
        onChange={(familyMessage) => change({ familyMessage })}
      />
      {gap && (
        <p id={`${id}-gap`} role="alert" className="flex items-center gap-2">
          <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {t(`documents.adjust.${gap}`)}
        </p>
      )}
    </DecisionForm>
  );
}
