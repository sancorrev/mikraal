import { dayNumber, daysOf, monthName, weekday } from "@/lib/activities/days";
import type { ActivityDates } from "@/lib/activities/types";
import { useTexts, useTextsLocale } from "../Texts";

/** The day is the anchor, as in the calendar of the families. */
export function DateCell({ dates }: { dates: ActivityDates }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { startDate } = dates;
  const days = daysOf(dates);
  return (
    <span className="flex items-center gap-3 py-1">
      <span className="min-w-8 text-title tabular-nums">{dayNumber(startDate)}</span>
      <span className="min-w-[3.5rem] text-small">
        <span className="block">{t("activities.weekday", { weekday: weekday(startDate, locale), month: monthName(startDate, locale) })}</span>
        {days > 1 && <span className="block text-ink-soft">{t("activities.days", { count: days })}</span>}
      </span>
    </span>
  );
}

/** A leaf of the calendar, where the initials of somebody would go. */
export function DateLeaf({ dates: { startDate } }: { dates: ActivityDates }) {
  const locale = useTextsLocale();
  return (
    <span className="flex w-avatar shrink-0 flex-col items-center text-center text-label text-ink-soft">
      <span>{weekday(startDate, locale)}</span>
      <span className="text-heading text-ink tabular-nums">{dayNumber(startDate)}</span>
      <span>{monthName(startDate, locale)}</span>
    </span>
  );
}
