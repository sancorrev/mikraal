"use client";

import { enrollments } from "@/lib/enrollments";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import type { EnrollmentDecisionProps } from "./decision-props";

/** The family is told, so it is asked first. */
export function WaitlistDialog({ enrollment, isOpen, onOpenChange, onDecide, onOvertaken }: EnrollmentDecisionProps) {
  const t = useTexts();
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <DecisionForm
        title={t("enrollments.waitlist.title", { name: enrollment.name })}
        description={t("enrollments.waitlist.text")}
        confirmLabel={t("enrollments.waitlist")}
        onConfirm={() => onDecide(() => enrollments.waitlist(enrollment.id))}
        onDone={() => onOpenChange(false)}
        onOvertaken={onOvertaken}
      />
    </ReviewDialog>
  );
}
