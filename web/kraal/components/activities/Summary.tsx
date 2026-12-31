import Link from "next/link";
import { shortDay } from "@/lib/activities/days";
import { countdown, forWhomFirst, hoursOf, money, spanOf } from "@/lib/activities/describe";
import { editActivityHref } from "@/lib/activities/routes";
import type { Activity } from "@/lib/activities/types";
import { BrandPanel } from "../BrandPanel";
import { Facts } from "../Facts";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

interface SummaryProps {
  activity: Activity;
  today: string;
  canChange: boolean;
  onPlaces: () => void;
}

/** When it is and what it is, one thing per line, and at its foot the way to change it. */
export function Summary({ activity, today, canChange, onPlaces }: SummaryProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { id, type, status, dates, place, organizer, signUp } = activity;
  return (
    <>
      <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
        <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
          <p className="text-heading">{spanOf(t, dates, locale)}</p>
          <p>{status === "cancelled" ? t("activities.state.cancelled") : countdown(t, dates, today)}</p>
        </div>
      </BrandPanel>
      <Section level={2} title={t(`activities.type.${type}`)}>
        <Facts
          size="lines"
          facts={[
            { label: t("activities.facts.for"), value: forWhomFirst(t, activity, locale) },
            { label: t("activities.facts.hours"), value: hoursOf(t, dates, locale) },
            ...(place ? [{ label: t("activities.facts.place"), value: place }] : []),
            ...(signUp ? [{ label: t("activities.facts.price"), value: money(t, signUp.priceCents ?? 0, locale) }] : []),
            ...(signUp?.instalments?.length ? [{ label: t("activities.facts.parts"), value: signUp.instalments.map(({ dueDate, amountCents }) => <span key={dueDate} className="block">{t("activities.facts.part", { amount: money(t, amountCents, locale), date: shortDay(dueDate, locale) })}</span>) }] : []),
            ...(organizer ? [{ label: t("activities.facts.organizer"), value: `${organizer.name} ${organizer.surnames}` }] : []),
          ]}
        />
        {canChange && (
          <div className="-mx-4 -mb-4 flex divide-x divide-line border-t border-line *:flex-1 *:rounded-none">
            <Button asChild variant="ghost" size="sm" className="compact:min-h-button">
              <Link href={editActivityHref(id)}>{t("activities.edit")}</Link>
            </Button>
            {signUp && (
              <Button variant="ghost" size="sm" className="compact:min-h-button" onClick={onPlaces}>
                {t("activities.places.change")}
              </Button>
            )}
          </div>
        )}
      </Section>
    </>
  );
}
