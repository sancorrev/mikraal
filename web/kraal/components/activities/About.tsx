import { Eye } from "lucide-react";
import type { Activity } from "@/lib/activities/types";
import { Facts } from "../Facts";
import { Section } from "../Section";
import { useTexts } from "../Texts";

/** What is written of it. With sign-ups it is only there if something is: who goes matters more. */
export function About({ activity: { type, status, description, whatToBring, signUp } }: { activity: Activity }) {
  const t = useTexts();
  const isCouncil = type === "council";
  const facts = [
    ...(description ? [{ label: t("activities.about.description"), value: <span className="whitespace-pre-line">{description}</span> }] : []),
    ...(whatToBring ? [{ label: t("activities.about.bring"), value: <span className="whitespace-pre-line">{whatToBring}</span> }] : []),
  ];
  if (signUp && facts.length === 0) return null;
  return (
    <Section level={2} title={t(isCouncil ? "activities.about.kraal" : "activities.about.families")}>
      {facts.length > 0 ? <Facts facts={facts} /> : <p>{t("activities.about.bare")}</p>}
      {status === "published" && !signUp && (
        <p className="flex items-start gap-2 text-ink-soft">
          <Eye aria-hidden="true" strokeWidth={1.75} className="h-lh w-icon-sm shrink-0" />
          {t(isCouncil ? "activities.about.onlyKraal" : "activities.about.noSignUp")}
        </p>
      )}
    </Section>
  );
}
