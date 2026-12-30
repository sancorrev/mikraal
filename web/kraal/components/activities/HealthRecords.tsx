import { Lock } from "lucide-react";
import { withPlace } from "@/lib/activities/describe";
import type { Signup } from "@/lib/activities/types";
import { Section } from "../Section";
import { useTexts } from "../Texts";

/**
 * Only for whoever can open them, that is to whom the server says it, and only whether there is one: apart from the
 * table, where no health data goes (S417).
 */
export function HealthRecords({ signups }: { signups: readonly Signup[] }) {
  const t = useTexts();
  const known = withPlace(signups).filter(({ healthRecord }) => healthRecord !== undefined);
  if (known.length === 0) return null;
  const missing = known.filter(({ healthRecord }) => healthRecord === "missing");
  return (
    <Section level={2} title={t("activities.health")} note={t("activities.taken", { taken: known.length - missing.length, places: known.length })}>
      <p>{missing.length === 0 ? t("activities.health.all") : t("activities.health.missing", { names: missing.map(({ member }) => `${member.name} ${member.surnames}`).join(", ") })}</p>
      <p className="flex items-start gap-2 text-small text-ink-soft">
        <Lock aria-hidden="true" strokeWidth={1.75} className="h-lh w-icon-sm shrink-0" />
        {t("activities.health.who")}
      </p>
    </Section>
  );
}
