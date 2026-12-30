"use client";

import type { ReactNode } from "react";
import { Top } from "@/components/inside/activities/pieces";
import { useInside } from "@/components/inside/InsideProvider";
import { PersonSelector } from "@/components/inside/PersonSelector";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { activitiesApi } from "@/lib/activities/client";
import type { CalendarActivity, CalendarRange } from "@/lib/activities/types";
import type { Right } from "@/lib/children/types";
import { everybody, type Whose } from "@/lib/whose";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";

/** Whoever can do any of these is told of the activities. Picking up or handing in documents does not show them. */
const FOLLOW: readonly Right[] = ["view", "sign", "pay", "notices"];

/** The people of the calendar and what there is for one of them, or for all, between two days. */
export function useCalendar(range: Omit<CalendarRange, "memberId">, person: string | undefined) {
  const { group } = useInside();
  const people = useLoaded("people", async () => (group ? everybody() : []));
  const receivers = people.data?.filter((p) => p.myRights.some((r) => FOLLOW.includes(r))) ?? [];
  const chosen = receivers.find((p) => p.id === person);
  // Somebody who is no longer there, or never was: everybody's.
  const asked = people.data && !chosen ? undefined : person;
  const calendar = useLoaded(`${asked ?? "all"}/${range.from}/${range.to}`, async () => ({
    person: asked,
    from: range.from,
    ...(group ? await activitiesApi.calendar({ ...range, memberId: asked }) : { timeZone: undefined, activities: [] as CalendarActivity[] }),
  }), { watch: true });
  // What there is belongs to another person or another month: it is not shown under the wrong name.
  const mine = calendar.data?.person === asked && calendar.data?.from === range.from ? calendar.data : undefined;
  return { receivers, chosen, group, calendar, data: mine };
}
export type LoadedCalendar = ReturnType<typeof useCalendar>;

/** 35 · The purple top with the people, the same in the list and in the month, and what could not load. */
export function CalendarFrame(props: { of: LoadedCalendar; onPerson: (id: string | undefined) => void; children: ReactNode }) {
  const t = useT();
  const { receivers, chosen, calendar, data } = props.of;
  const failed = calendar.error !== undefined && !calendar.loading;
  return (
    <main className={u.page} aria-busy={calendar.loading}>
      <Top href="/inicio" label="calendar.backHome" back name={t("calendar.home")}>
        <Title as="h1" size={44}>{t("calendar.title")}</Title>
        {receivers.length > 1 && <PersonSelector people={receivers} person={chosen?.id} onPerson={props.onPerson} />}
      </Top>
      {data ? (
        <>
          {failed && <div className={[u.margin, a.stale].join(" ")}><Staleness at={calendar.at} error={calendar.error} /></div>}
          {props.children}
        </>
      ) : failed ? <LoadFailed error={calendar.error} retry={calendar.reload} /> : <Loading untitled />}
    </main>
  );
}

export const sectionNames = (people: readonly Whose[]) => [...new Set(people.flatMap((p) => (p.section ? [p.section.name] : [])))];
