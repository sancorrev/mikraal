import { forWhom } from "@/lib/activities/describe";
import { takesSignUps, type ActivityDraft } from "@/lib/activities/draft";
import type { ManagesFor } from "@/lib/activities/types";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts, useTextsLocale } from "../Texts";
import { Bullets } from "./Bullets";

interface PublishFormProps {
  draft: ActivityDraft;
  managesFor: ManagesFor;
  onConfirm: () => Promise<void>;
  onDone: () => void;
  onOvertaken: () => void;
}

/** Who will see it and what can no longer be changed: it is said before. */
export function PublishForm({ draft, managesFor, ...form }: PublishFormProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { type, title, isForAll, sectionIds } = draft;
  const sections = forWhom(t, { type, allSections: isForAll, sections: managesFor.sections.filter(({ id }) => sectionIds.has(id)) }, locale);
  const isCouncil = type === "council";
  const kind = takesSignUps(draft) ? "" : ".noSignUp";
  return (
    <DecisionForm
      {...form}
      title={t("activities.publish.title", { title: title.trim() })}
      description={isCouncil ? t("activities.publish.kraal") : t(`activities.publish.families${kind}`, { sections })}
      confirmLabel={t("activities.form.publish")}
    >
      <Bullets items={[t(isCouncil ? "activities.publish.later.kraal" : `activities.publish.later${kind}`), t(`activities.publish.never${kind}`)]} />
    </DecisionForm>
  );
}
