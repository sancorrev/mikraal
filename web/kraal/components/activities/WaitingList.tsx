import { dayOf, shortDay } from "@/lib/activities/days";
import { inLine } from "@/lib/activities/describe";
import type { Activity, Signup, Signups } from "@/lib/activities/types";
import type { Translate } from "@/lib/i18n";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";

interface WaitingListProps {
  activity: Activity;
  signups: Signups;
  canOffer: boolean;
  onOffer: (signup: Signup) => void;
}

/** By order of arrival mikraal offers the places by itself, so there is nothing to press. */
export function WaitingList({ activity: { signUp, timeZone }, signups: { signups, summary }, canOffer, onOffer }: WaitingListProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const line = inLine(signups);
  if (line.length === 0) return null;
  const isChosen = signUp?.waitlist === "coordination";
  const free = summary.freePlaces ?? 0;
  const day = (moment: string) => shortDay(dayOf(moment, timeZone), locale);
  return (
    <Section level={2} title={t("activities.line")} note={line.length === 1 ? t("activities.line.one") : t("activities.line.many", { count: line.length })}>
      <p className="text-small text-ink-soft">{isChosen ? howMany(t, free, canOffer) : t("activities.line.arrival")}</p>
      <ul className="flex flex-col divide-y divide-line">
        {line.map((signup) => {
          const { id, member, status, requestedAt, offeredUntil } = signup;
          const name = `${member.name} ${member.surnames}`;
          return (
            <li key={id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0 compact:py-2">
              <Avatar name={name} />
              <span className="min-w-0 flex-1">
                <span className="block text-strong wrap-anywhere">{name}</span>
                <span className="block text-small text-ink-soft">
                  {status === "place-offered" && offeredUntil ? t("activities.line.offered", { date: day(offeredUntil) }) : t("activities.line.since", { date: day(requestedAt) })}
                </span>
              </span>
              {isChosen && canOffer && status === "waiting" && free > 0 && (
                <Button variant="ghost" size="sm" className="-mr-4 compact:-mr-2" aria-label={t("activities.offer.to", { name })} onClick={() => onOffer(signup)}>
                  {t("activities.offer")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function howMany(t: Translate, free: number, canOffer: boolean) {
  if (free === 0) return t("activities.line.full");
  const who = canOffer ? "" : ".others";
  return t(free === 1 ? (`activities.line.free${who}.one` as const) : (`activities.line.free${who}.many` as const), { count: free });
}
