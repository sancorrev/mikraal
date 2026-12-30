import { useState } from "react";
import { activities } from "@/lib/activities";
import type { Candidate } from "@/lib/activities/types";
import { choicesOf } from "@/lib/choices";
import { uuidv7 } from "@/lib/uuid";
import { SelectField } from "../ChoiceField";
import { CannotDo } from "../review/CannotDo";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";
import type { DecidingProps } from "./AskedDialog";
import { meanwhile } from "./meanwhile";

const fullName = ({ name, surnames }: Candidate) => `${name} ${surnames}`;

/** Somebody who asks at the door: their place is kept, and their family still has to sign. */
export function SignUpForm({ activity: { id, title, signups }, candidates, onDone, onOvertaken }: DecidingProps & { candidates: readonly Candidate[] }) {
  const t = useTexts();
  // An id for each one chosen: the server takes it as the same sign-up however many times it arrives.
  const [{ chosen, signupId }, setChosen] = useState(() => ({ chosen: candidates[0]!, signupId: uuidv7() }));
  const [section, ...others] = choicesOf(candidates.map((one) => one.section));
  const isOneSection = others.length === 0;
  const heading = isOneSection ? t("activities.signUp.title.section", { section: section!.name }) : t("activities.signUp.title");
  if (signups?.freePlaces === 0) return <CannotDo title={heading} text={t("activities.signUp.full")} />;
  return (
    <DecisionForm
      title={heading}
      description={t("activities.signUp.text", { title })}
      confirmLabel={t("activities.signUp")}
      onConfirm={() => meanwhile(t, () => activities.signUp(id, signupId, chosen.id))}
      onDone={() => onDone(t("activities.signUp.done", { name: fullName(chosen) }))}
      onOvertaken={onOvertaken}
    >
      <SelectField
        label={t("roster.member")}
        options={candidates.map((one) => ({ id: one.id, label: isOneSection ? fullName(one) : t("activities.signUp.name", { name: fullName(one), section: one.section.name }) }))}
        value={chosen.id}
        onChange={(memberId) => setChosen({ chosen: candidates.find((one) => one.id === memberId)!, signupId: uuidv7() })}
      />
    </DecisionForm>
  );
}
