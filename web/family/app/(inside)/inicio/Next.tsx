"use client";

import { useState } from "react";
import { Days } from "@/components/inside/activities/Days";
import { AreaFailed, Section } from "@/components/inside/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { activitiesApi } from "@/lib/activities/client";
import { addDays, AHEAD, todayIn } from "@/lib/activities/days";
import { isForHome } from "@/lib/activities/describe";
import { byDay } from "@/lib/activities/month";
import { CALENDAR } from "@/lib/activities/places";
import type { FamilyCalendar } from "@/lib/activities/types";
import { ApiError } from "@/lib/http";

/** With more than these, the calendar is the place. */
const FEW = 3;

/**
 * The next activities. They are asked for apart, at the same time as the home, that never waits for them. Whoever this
 * account does not follow in the activities has none, and it is not a failure.
 */
export function useNext(person: string | undefined) {
  const [today] = useState(() => todayIn());
  return useLoaded(`next/${person ?? "all"}`, async (): Promise<{ person?: string; calendar?: FamilyCalendar }> => {
    try {
      return { person, calendar: await activitiesApi.calendar({ from: today, to: addDays(today, AHEAD), memberId: person }) };
    } catch (e) {
      if (e instanceof ApiError && e.code === "not-found") return { person };
      throw e;
    }
  }, { watch: true });
}
export type LoadedNext = ReturnType<typeof useNext>;

/** 35 · «Lo próximo». Nothing if there is nothing; `known`, if the home already says that the activities failed. */
export function Next({ of, person, known }: { of: LoadedNext; person?: string; known: boolean }) {
  const t = useT();
  const { data, error, loading } = of;
  const mine = data && data.person === person ? data : undefined;
  if (!mine) {
    if (error === undefined || known) return null;
    return <AreaFailed title={t("home.areaFailed", { area: t("home.area.activities") })} retry={of.reload} busy={loading} />;
  }
  const { calendar } = mine;
  const next = calendar?.activities.filter(isForHome).slice(0, FEW);
  if (!calendar || !next?.length) return null;
  return (
    <Section title={t("calendar.next")}>
      <Days days={byDay(next, todayIn(calendar.timeZone))} />
      <ButtonLink href={CALENDAR} kind="quiet" trailing="calendar">{t("calendar.see")}</ButtonLink>
    </Section>
  );
}
