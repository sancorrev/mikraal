"use client";

import { useRef, useState } from "react";
import { useTexts } from "../Texts";
import { DecisionForm } from "./DecisionForm";
import { MessageField } from "./MessageField";
import { ReviewDialog } from "./ReviewDialog";

interface ReasonDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** «Rechazar el cambio de Lucía». */
  title: string;
  description: string;
  /** Verb and object: «Rechazar cambio». */
  confirmLabel: string;
  /** The family will read it: it is said next to the field. */
  isReadByFamily: boolean;
  /** Limits of the contract's field. */
  minLength?: number;
  maxLength?: number;
  /** If it fails, the dialog stays open with what was written. */
  onConfirm: (reason: string) => Promise<void>;
  onOvertaken?: (what: string) => void;
}

/** Asks for a reason that cannot be left out. */
export function ReasonDialog({ isOpen, onOpenChange, ...form }: ReasonDialogProps) {
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <ReasonForm {...form} onDone={() => onOpenChange(false)} />
    </ReviewDialog>
  );
}

type ReasonFormProps = Omit<ReasonDialogProps, "isOpen" | "onOpenChange"> & { onDone: () => void };

/** The same, for a dialog that already is there. */
export function ReasonForm({ isReadByFamily, minLength = 1, maxLength = 1000, onConfirm, ...form }: ReasonFormProps) {
  const t = useTexts();
  const field = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState("");
  const [isMissing, setIsMissing] = useState(false);

  function confirm() {
    const written = reason.trim();
    if (written.length >= minLength) return onConfirm(written);
    setIsMissing(true);
    field.current?.focus();
  }

  return (
    <DecisionForm {...form} onConfirm={confirm}>
      <MessageField
        fieldRef={field}
        label={t("reason.label")}
        value={reason}
        maxLength={maxLength}
        isRequired
        audience={isReadByFamily ? t("reason.familyReads") : undefined}
        missing={isMissing ? t("reason.missing") : undefined}
        onChange={(value) => {
          setReason(value);
          setIsMissing(false);
        }}
      />
    </DecisionForm>
  );
}
