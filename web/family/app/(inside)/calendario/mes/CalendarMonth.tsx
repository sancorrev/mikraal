"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ActivityRow } from "@/components/inside/activities/Days";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon, SquareButton } from "@/components/ui";
import { dayHeading, dayOfMonth, daysOf, isLong, monthTitle, numberOf, todayIn } from "@/lib/activities/days";
import { calendarState } from "@/lib/activities/describe";
import { blanksOf, daysOfMonth, dayToShow, firstOf, lastOf, monthOf, moveMonth, onDay, type MonthDay } from "@/lib/activities/month";
import { CALENDAR, CALENDAR_MONTH } from "@/lib/activities/places";
import { CalendarFrame, useCalendar } from "../CalendarFrame";
import { useCalendarAddress } from "../useCalendarAddress";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import s from "../calendar.module.css";

/** Two leaves at most: more would not fit under a day, and the number is said in words. */
const LEAVES = 2;

/** 35 · A month, with a leaf under each day for what starts on it, and below what there is on the day chosen. */
export function CalendarMonth() {
  const t = useT();
  const locale = useLocale();
  const { person, day: asked, put, of: address } = useCalendarAddress();
  const [device] = useState(() => todayIn());
  /** A month without a day chosen in it yet. */
  const [turned, setTurned] = useState<string>();
  const month = turned ?? monthOf(asked ?? device);
  const loaded = useCalendar({ from: firstOf(month), to: lastOf(month) }, person);
  const { data, chosen } = loaded;
  const today = data?.timeZone ? todayIn(data.timeZone) : device;
  const activities = useMemo(() => data?.activities ?? [], [data]);
  const days = useMemo(() => daysOfMonth(month, activities), [month, activities]);
  const day = asked && monthOf(asked) === month ? asked : dayToShow(month, today, activities);
  const there = onDay(activities, day);
  const turn = (by: number) => {
    setTurned(moveMonth(month, by));
    put(CALENDAR_MONTH, { person });
  };
  const choose = (d: string) => {
    setTurned(undefined);
    put(CALENDAR_MONTH, { person, day: d });
  };
  const name = (by: number) => monthTitle(locale, moveMonth(month, by), today);
  // Between months, what is on screen stays: only the leaves wait for the answer.
  const frame = { ...loaded, data: loaded.data ?? (loaded.calendar.data && loaded.calendar.error === undefined ? loaded.calendar.data : undefined) };
  return (
    <CalendarFrame of={frame} onPerson={(id) => put(CALENDAR_MONTH, { person: id, day: asked })}>
      <div className={s.month}>
        <section className={s.monthTop}>
          <div className={s.monthHead}>
            <SquareButton icon="chevronLeft" label={name(-1)} onClick={() => turn(-1)} />
            <Title as="h2" size={27}><span aria-live="polite">{name(0)}</span></Title>
            <SquareButton icon="chevronRight" label={name(1)} onClick={() => turn(1)} />
          </div>
          <div className={s.grid} role="group" aria-label={name(0)}>
            {t("calendar.weekdays").split(" ").map((letter, i) => <span key={i} aria-hidden="true" className={s.letter}>{letter}</span>)}
            {Array.from({ length: blanksOf(month) }, (_, i) => <span key={`blank-${i}`} />)}
            {days.map((d) => <DayButton key={d.day} of={d} today={today} chosen={d.day === day} onChoose={choose} />)}
          </div>
          <div className={u.margin}>
            <Link href={address(CALENDAR, { person: chosen?.id })} className={a.link}><Icon name="list" size={20} /><span>{t("calendar.seeList")}</span></Link>
          </div>
        </section>
        <section className={[u.margin, u.section].join(" ")} aria-live="polite">
          <Title as="h2" size={27}>{dayHeading(locale, day)}</Title>
          {there.length > 0 ? <ul className={a.ofDay}>{there.map((x) => <ActivityRow key={x.id} activity={x} day={isLong(x.dates) ? "" : day} />)}</ul> : data && <p>{t("calendar.nothingThatDay")}</p>}
        </section>
      </div>
    </CalendarFrame>
  );
}

function DayButton({ of, today, chosen, onChoose }: { of: MonthDay; today: string; chosen: boolean; onChoose: (day: string) => void }) {
  const name = useDayName(of, today);
  const { day, starts, goesOn } = of;
  const last = goesOn?.dates.endDate === day;
  const long = starts.find((x) => isLong(x.dates));
  const look = [
    starts.length > 0 || goesOn ? s.full : "",
    day === today ? s.today : "",
    goesOn ? (last ? s.ends : s.goesOn) : long ? s.begins : "",
    chosen ? s.chosen : "",
  ];
  return (
    <button type="button" aria-pressed={chosen} aria-label={name} className={look.filter(Boolean).join(" ")} onClick={() => onChoose(day)}>
      <span className={s.number}>{numberOf(day)}</span>
      <span className={s.leaves} aria-hidden="true">
        {starts.slice(0, LEAVES).map((x) => <svg key={x.id} viewBox="0 0 10 10"><path d="M0 10A10 10 0 0 1 10 0A10 10 0 0 1 0 10Z" /></svg>)}
      </span>
    </button>
  );
}

/** «14 de noviembre. 1 actividad, de 2 días». */
function useDayName({ day, starts, goesOn }: MonthDay, today: string) {
  const t = useT();
  const locale = useLocale();
  const name = dayOfMonth(locale, day);
  const said = day === today ? t("calendar.dayToday", { day: name }) : name;
  if (starts.length === 0) return goesOn ? t("calendar.dayGoesOn", { day: said, start: numberOf(goesOn.dates.startDate) }) : said;
  const count = t(starts.length === 1 ? "calendar.dayOne" : "calendar.dayMany", { day: said, count: starts.length });
  const lasts = starts.length === 1 && isLong(starts[0]!.dates) ? t("calendar.dayLasts", { day: count, count: daysOf(starts[0]!.dates) }) : count;
  return starts.some((x) => calendarState(t, locale, x).tone === "asks") ? t("calendar.dayAsks", { day: lasts }) : lasts;
}
