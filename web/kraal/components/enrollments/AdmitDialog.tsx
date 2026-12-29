"use client";

import { CircleAlert } from "lucide-react";
import { useId, useRef, useState } from "react";
import { enrollments } from "@/lib/enrollments";
import { admissionOf, adultCase, overCapacity, RIGHTS, startingRights, withRight, type RightsByGuardian } from "@/lib/enrollments/admission";
import type { ApplicantGuardian, Enrollment, Occupancy, Right } from "@/lib/enrollments/types";
import { relationshipText } from "@/lib/relationship";
import { CheckboxRow } from "../CheckboxRow";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import { Field, FieldLabel } from "../ui/field";
import { Select } from "../ui/select";
import type { EnrollmentDecisionProps } from "./decision-props";
import { placesText } from "./texts";

interface AdmitDialogProps extends EnrollmentDecisionProps {
  /** The sections this person may admit into, with their places. */
  occupancy: readonly Occupancy[];
}

export function AdmitDialog({ isOpen, onOpenChange, ...form }: AdmitDialogProps) {
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <AdmitForm {...form} onDone={() => onOpenChange(false)} />
    </ReviewDialog>
  );
}

type AdmitFormProps = Omit<AdmitDialogProps, "isOpen" | "onOpenChange"> & { onDone: () => void };
type Gap = "section" | "capacity";

/** The section, the express confirmation when it is full, and what each guardian will be able to do. */
function AdmitForm({ enrollment, occupancy, onDecide, onDone, onOvertaken }: AdmitFormProps) {
  const t = useTexts();
  const [sectionId, setSectionId] = useState(enrollment.section?.id ?? "");
  const [rights, setRights] = useState<RightsByGuardian>(() => startingRights(enrollment.guardians));
  const [confirmsOverCapacity, setConfirmsOverCapacity] = useState(false);
  const [gap, setGap] = useState<Gap>();
  const section = useRef<HTMLSelectElement>(null);
  const capacity = useRef<HTMLButtonElement>(null);
  const place = occupancy.find((one) => one.section.id === sectionId);
  const over = overCapacity(place);
  const adult = adultCase(enrollment);

  function confirm() {
    if (!sectionId) {
      setGap("section");
      section.current?.focus();
      return;
    }
    if (over && !confirmsOverCapacity) {
      setGap("capacity");
      capacity.current?.focus();
      return;
    }
    const choice = { sectionId, rights, confirmsOverCapacity: over !== undefined && confirmsOverCapacity };
    return onDecide(() => enrollments.admit(enrollment.id, admissionOf(enrollment, choice)));
  }

  return (
    <DecisionForm
      title={t("enrollments.admit.title", { name: enrollment.name })}
      description={t(`enrollments.admit.text.${adult}`)}
      confirmLabel={t("enrollments.admit")}
      onConfirm={confirm}
      onDone={onDone}
      onOvertaken={onOvertaken}
    >
      <SectionField
        occupancy={occupancy}
        own={enrollment.section}
        value={sectionId}
        isMissing={gap === "section"}
        fieldRef={section}
        onChange={(id) => {
          setSectionId(id);
          // What was confirmed was for the other section.
          setConfirmsOverCapacity(false);
          setGap(undefined);
        }}
      />
      {over && place && (
        <div className="flex flex-col gap-2 rounded-card bg-brand-soft p-4">
          <p className="text-strong">{t("enrollments.over.title", { section: place.section.name, ...over })}</p>
          <CheckboxRow
            inputRef={capacity}
            label={t("enrollments.over.confirm")}
            isChecked={confirmsOverCapacity}
            isInvalid={gap === "capacity"}
            onChange={(isChecked) => {
              setConfirmsOverCapacity(isChecked);
              setGap(undefined);
            }}
          />
          {gap === "capacity" && <Missing text={t("enrollments.over.missing")} />}
        </div>
      )}
      {enrollment.guardians.length > 0 && (
        <div className="flex flex-col gap-3">
          <p>{t(adult === "self" ? "enrollments.rights.self" : "enrollments.rights.text")}</p>
          {enrollment.guardians.map((guardian) => (
            <GuardianRights
              key={guardian.index}
              guardian={guardian}
              given={rights[guardian.index] ?? []}
              onChange={(right, isGiven) => setRights((before) => withRight(before, guardian.index, right, isGiven))}
            />
          ))}
        </div>
      )}
    </DecisionForm>
  );
}

interface SectionFieldProps {
  occupancy: readonly Occupancy[];
  own: Enrollment["section"];
  value: string;
  isMissing: boolean;
  fieldRef: React.Ref<HTMLSelectElement>;
  onChange: (id: string) => void;
}

/** A choice only for whoever can admit into another section. For the rest, it is said and that is all. */
function SectionField({ occupancy, own, value, isMissing, fieldRef, onChange }: SectionFieldProps) {
  const t = useTexts();
  const id = useId();
  const [only] = occupancy;
  if (own && occupancy.length < 2) {
    return <p className="text-strong">{only ? `${own.name} · ${placesText(t, only)}` : own.name}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <Field>
        <FieldLabel htmlFor={id}>{t("enrollments.section")}</FieldLabel>
        <Select
          ref={fieldRef}
          id={id}
          required
          value={value}
          aria-invalid={isMissing || undefined}
          aria-describedby={isMissing ? `${id}-missing` : undefined}
          onChange={(event) => onChange(event.target.value)}
        >
          {!own && <option value="">{t("enrollments.section.choose")}</option>}
          {occupancy.map((place) => (
            <option key={place.section.id} value={place.section.id}>
              {`${place.section.name} · ${placesText(t, place)}`}
            </option>
          ))}
        </Select>
      </Field>
      {isMissing && <Missing id={`${id}-missing`} text={t("errors.no-section")} />}
    </div>
  );
}

function Missing({ id, text }: { id?: string; text: string }) {
  return (
    <p id={id} role="alert" className="flex items-center gap-2 text-small">
      <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
      {text}
    </p>
  );
}

interface GuardianRightsProps {
  guardian: ApplicantGuardian;
  given: readonly Right[];
  onChange: (right: Right, isGiven: boolean) => void;
}

function GuardianRights({ guardian, given, onChange }: GuardianRightsProps) {
  const t = useTexts();
  const relationship = relationshipText(t, guardian.relationship);
  return (
    <fieldset className="min-w-0 rounded-card bg-muted p-4">
      <legend className="float-left mb-1 w-full wrap-anywhere">
        <span className="block text-strong">{`${guardian.name} ${guardian.surnames}`}</span>
        <span className="block text-small text-ink-soft">
          {[relationship, guardian.applicant ? t("enrollments.applicant") : undefined].filter(Boolean).join(" · ")}
        </span>
      </legend>
      <div className="clear-both grid tablet:grid-cols-2">
        {RIGHTS.map((right) => (
          <CheckboxRow key={right} label={t(`right.${right}`)} isChecked={given.includes(right)} onChange={(isGiven) => onChange(right, isGiven)} />
        ))}
      </div>
      {!guardian.applicant && (
        <p className="text-small text-ink-soft">{t(guardian.email ? "enrollments.invited" : "enrollments.notInvited")}</p>
      )}
    </fieldset>
  );
}
