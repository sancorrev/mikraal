import { addDays, isLong } from "./days";
import type { CalendarActivity } from "./types";

/** 35 by months. A month is «2026-11»; the weeks start on Monday. */
export const monthOf = (day: string) => day.slice(0, 7);
export const firstOf = (month: string) => `${month}-01`;
export function moveMonth(month: string, by: number) {
  const [year = 0, m = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
}
export const lastOf = (month: string) => addDays(firstOf(moveMonth(month, 1)), -1);
/** The empty places before the first day. */
export const blanksOf = (month: string) => (new Date(`${firstOf(month)}T00:00:00Z`).getUTCDay() + 6) % 7;

export interface MonthDay {
  day: string;
  /** Those that start that day. */
  starts: CalendarActivity[];
  /** One that started before and is still going on. */
  goesOn?: CalendarActivity;
}

export const isOn = (a: CalendarActivity, day: string) => a.dates.startDate <= day && day <= a.dates.endDate;
/** What there is that day, first what starts. */
export const onDay = (activities: readonly CalendarActivity[], day: string) => {
  const those = activities.filter((a) => isOn(a, day));
  return [...those.filter((a) => a.dates.startDate === day), ...those.filter((a) => a.dates.startDate !== day)];
};

export function daysOfMonth(month: string, activities: readonly CalendarActivity[]): MonthDay[] {
  const last = Number(lastOf(month).slice(8));
  return Array.from({ length: last }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
    // A cancelled one leaves no mark: nothing happens that day.
    const there = activities.filter((a) => a.status !== "cancelled" && isOn(a, day));
    return { day, starts: there.filter((a) => a.dates.startDate === day), goesOn: there.find((a) => a.dates.startDate !== day && isLong(a.dates)) };
  });
}

/** The day that comes chosen: today, or else the first with something, or the first. */
export function dayToShow(month: string, today: string, activities: readonly CalendarActivity[]) {
  if (monthOf(today) === month) {
    const next = daysOfMonth(month, activities).find((d) => d.day >= today && d.starts.length > 0);
    return next?.day ?? today;
  }
  return daysOfMonth(month, activities).find((d) => d.starts.length > 0)?.day ?? firstOf(month);
}

/** The list, by months and days: what already started is under today. */
export interface DayGroup {
  day: string;
  activities: CalendarActivity[];
}
export function byDay(activities: readonly CalendarActivity[], today: string): DayGroup[] {
  const days = new Map<string, CalendarActivity[]>();
  for (const a of activities) {
    const day = a.dates.startDate < today ? today : a.dates.startDate;
    days.set(day, [...(days.get(day) ?? []), a]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, of]) => ({ day, activities: of }));
}
export function byMonth(days: readonly DayGroup[]): { month: string; days: DayGroup[] }[] {
  const months: { month: string; days: DayGroup[] }[] = [];
  for (const d of days) {
    const last = months.at(-1);
    if (last?.month === monthOf(d.day)) last.days.push(d);
    else months.push({ month: monthOf(d.day), days: [d] });
  }
  return months;
}
