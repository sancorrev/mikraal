import { activities } from "@/lib/activities";
import { placed } from "@/lib/activities/describe";
import type { Activity, Candidate, Signup } from "@/lib/activities/types";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";
import { Bullets } from "./Bullets";
import { meanwhile } from "./meanwhile";
import { PlacesForm } from "./PlacesForm";
import { SignUpForm } from "./SignUpForm";

/** What is being decided about an activity. */
export type Asked = { what: "cancel" } | { what: "places" } | { what: "offer"; signup: Signup } | { what: "signUp"; candidates: readonly Candidate[] };

export interface DecidingProps {
  activity: Activity;
  /** What has been done, to be read once the dialog is closed. */
  onDone: (text: string) => void;
  onOvertaken: () => void;
}

export function AskedDialog({ asked, ...deciding }: DecidingProps & { asked: Asked }) {
  switch (asked.what) {
    case "cancel":
      return <CancelForm {...deciding} />;
    case "places":
      return <PlacesForm {...deciding} />;
    case "offer":
      return <OfferForm {...deciding} signup={asked.signup} />;
    case "signUp":
      return <SignUpForm {...deciding} candidates={asked.candidates} />;
  }
}

function CancelForm({ activity, onDone, onOvertaken }: DecidingProps) {
  const t = useTexts();
  const { id, title, type, signUp, signups } = activity;
  const who = type === "council" ? "kraal" : "families";
  const going = signups ? placed(signups) : 0;
  return (
    <DecisionForm
      title={t("activities.cancel.title", { title })}
      description={t("activities.cancel.text")}
      confirmLabel={t("activities.cancel")}
      backLabel={t("activities.cancel.back")}
      onConfirm={() => meanwhile(t, () => activities.cancel(id))}
      onDone={() => onDone(t(`activities.cancel.done.${who}`))}
      onOvertaken={onOvertaken}
    >
      <Bullets
        items={[
          t(who === "families" && !signUp ? "activities.cancel.families.noSignUp" : `activities.cancel.${who}`),
          ...(going > 0 ? [going === 1 ? t("activities.cancel.places.one") : t("activities.cancel.places.many", { count: going })] : []),
          ...(signUp?.priceCents ? [t("activities.cancel.money")] : []),
        ]}
      />
    </DecisionForm>
  );
}

function OfferForm({ activity: { id, signUp }, signup, onDone, onOvertaken }: DecidingProps & { signup: Signup }) {
  const t = useTexts();
  const name = `${signup.member.name} ${signup.member.surnames}`;
  const hours = signUp?.offerHours ?? 0;
  return (
    <DecisionForm
      title={t("activities.offer.title", { name })}
      description={t("activities.offer.text", { hours })}
      confirmLabel={t("activities.offer")}
      onConfirm={() => meanwhile(t, () => activities.offer(id, signup.id))}
      onDone={() => onDone(t("activities.offer.done", { name, hours }))}
      onOvertaken={onOvertaken}
    />
  );
}
