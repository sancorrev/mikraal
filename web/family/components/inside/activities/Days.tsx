"use client";

import Link from "next/link";
import { useLocale, useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { calendarDetail, calendarPlace, calendarState } from "@/lib/activities/describe";
import { numberOf, shortWeekday } from "@/lib/activities/days";
import type { DayGroup } from "@/lib/activities/month";
import type { CalendarActivity } from "@/lib/activities/types";
import { Title } from "../pieces";
import s from "./activities.module.css";

/** An activity in a list: its background says whether something is asked of the family, and always in words too. */
export function ActivityRow({ activity, day }: { activity: CalendarActivity; day: string }) {
  const t = useT();
  const locale = useLocale();
  const state = calendarState(t, locale, activity);
  // One that already started says until when it goes on.
  const goesOn = activity.dates.startDate !== day;
  return (
    <li>
      <Link href={calendarPlace(activity, state)} className={[s.activity, state.tone === "plain" ? "" : s[state.tone]].join(" ")}>
        <span className={s.text}>
          <span className={s.title}>{activity.title}</span>
          <span className={s.detail}>{calendarDetail(t, locale, activity, goesOn)}</span>
          {state.text && <span className={s.state}>{state.icon && <Icon name={state.icon} size={18} />}<span>{state.text}</span></span>}
        </span>
        <Icon name="chevronRight" size={20} />
      </Link>
    </li>
  );
}

/** 35 · Days with what there is on each, in order. */
export function Days({ days }: { days: readonly DayGroup[] }) {
  const locale = useLocale();
  return (
    <ul className={s.days}>
      {days.map(({ day, activities }) => (
        <li key={day} className={s.day}>
          <p className={s.date}>
            <Title as="span" size={34}>{numberOf(day)}</Title>
            <span className={s.weekday}>{shortWeekday(locale, day)}</span>
          </p>
          <ul className={s.ofDay}>{activities.map((a) => <ActivityRow key={a.id} activity={a} day={day} />)}</ul>
        </li>
      ))}
    </ul>
  );
}
