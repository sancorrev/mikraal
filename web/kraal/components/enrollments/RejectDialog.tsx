"use client";

import { useState } from "react";
import { enrollments } from "@/lib/enrollments";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import { FamilyBlock, KraalOnlyBlock } from "../Audience";
import type { EnrollmentDecisionProps } from "./decision-props";

/** Limits of the contract. */
const MESSAGE_LENGTH = 1000;
const NOTE_LENGTH = 2000;

/** Neither text is compulsory, and each one says who will read it. */
export function RejectDialog({ isOpen, onOpenChange, ...form }: EnrollmentDecisionProps) {
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <RejectForm {...form} onDone={() => onOpenChange(false)} />
    </ReviewDialog>
  );
}

type RejectFormProps = Omit<EnrollmentDecisionProps, "isOpen" | "onOpenChange"> & { onDone: () => void };

function RejectForm({ enrollment, onDecide, onDone, onOvertaken }: RejectFormProps) {
  const t = useTexts();
  const [familyMessage, setFamilyMessage] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const written = (text: string) => text.trim() || undefined;
  return (
    <DecisionForm
      title={t("enrollments.reject.title", { name: enrollment.name })}
      description={t("enrollments.reject.text")}
      confirmLabel={t("enrollments.reject")}
      onConfirm={() =>
        onDecide(() =>
          enrollments.reject(enrollment.id, { familyMessage: written(familyMessage), internalNote: written(internalNote) }),
        )
      }
      onDone={onDone}
      onOvertaken={onOvertaken}
    >
      <FamilyBlock>
        <MessageField label={t("enrollments.reject.familyMessage")} value={familyMessage} maxLength={MESSAGE_LENGTH} onChange={setFamilyMessage} />
      </FamilyBlock>
      <KraalOnlyBlock>
        <MessageField label={t("enrollments.reject.internalNote")} value={internalNote} maxLength={NOTE_LENGTH} onChange={setInternalNote} />
      </KraalOnlyBlock>
    </DecisionForm>
  );
}
