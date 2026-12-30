import { daysBetween, shortDay } from "@/lib/activities/days";
import { placed } from "@/lib/activities/describe";
import type { SignUpConditions, SignupSummary } from "@/lib/activities/types";
import { cn } from "@/lib/cn";
import type { Translate } from "@/lib/i18n";
import { Meter } from "../Meter";
import { useTexts, useTextsLocale } from "../Texts";
import { Card } from "../ui/card";

interface FiguresProps {
  signUp: SignUpConditions;
  summary: SignupSummary;
  today: string;
}

/** The numbers of the whole activity, in one strip: whoever sees only one section also needs them. */
export function Figures({ signUp: { places, until }, summary, today }: FiguresProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const going = placed(summary);
  const signed = going - summary.toSign;
  const { offered } = summary;
  return (
    <Card>
      <dl className="-ml-4 grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-y-4 overflow-hidden">
        <Figure label={t("activities.figures.placed")} value={places === undefined ? String(going) : t("activities.taken", { taken: going, places })}>
          {places !== undefined && <Meter value={going} max={places} />}
          {offered > 0 && <Note>{offered === 1 ? t("activities.figures.offered.one") : t("activities.figures.offered.many", { count: offered })}</Note>}
        </Figure>
        <Figure label={t("activities.figures.signed")} value={going === 0 ? "–" : t("activities.taken", { taken: signed, places: going })}>
          {going === 0 ? <Note>{t("activities.figures.nobody")}</Note> : <Meter value={signed} max={going} tone="settled" />}
        </Figure>
        {until && (
          <Figure className="max-tablet:col-span-full" label={t("activities.figures.until")} value={t("activities.until.day", { date: shortDay(until, locale) })}>
            <Note>{timeLeft(t, daysBetween(today, until))}</Note>
          </Figure>
        )}
      </dl>
    </Card>
  );
}

/** The last day is included. */
function timeLeft(t: Translate, days: number) {
  if (days < 0) return t("activities.figures.left.over");
  if (days === 0) return t("activities.figures.left.today");
  return days === 1 ? t("activities.figures.left.one") : t("activities.figures.left.many", { count: days });
}

const Note = ({ children }: { children: React.ReactNode }) => <p className="text-small text-ink-soft">{children}</p>;

interface FigureProps {
  label: string;
  value: string;
  className?: string;
  children: React.ReactNode;
}

/** Each one draws the line before it, and the first of a row falls out of the panel. */
const Figure = ({ label, value, className, children }: FigureProps) => (
  <div className={cn("-ml-px flex flex-col gap-1 border-l border-line px-4", className)}>
    <dt className="text-label text-ink-soft">{label}</dt>
    <dd className="text-heading tabular-nums">{value}</dd>
    <dd className="flex flex-col gap-1">{children}</dd>
  </div>
);
