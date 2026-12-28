/**
 * Pure rules the app uses to help while filling in an application. The server decides (decision S45);
 * these only preview the same result.
 */

export interface SectionRange {
  type: string;
  name: string;
  minAge: number;
  maxAge: number;
}

/** «2026–27» → 2026: the year the round starts. */
export function roundStartYear(roundName: string | undefined): number | undefined {
  const match = roundName?.match(/\d{4}/);
  return match ? Number(match[0]) : undefined;
}

/** Age in the round: the round's start year minus the birth year (S45). */
export function ageInRound(roundName: string | undefined, birthYear: number): number | undefined {
  const start = roundStartYear(roundName);
  return start === undefined ? undefined : start - birthYear;
}

/** The section that covers that age, or none: then the application goes to the waiting list. */
export function sectionFor<T extends SectionRange>(sections: readonly T[], roundName: string | undefined, birthYear: number): T | undefined {
  const age = ageInRound(roundName, birthYear);
  if (age === undefined) return undefined;
  return sections.find((s) => age >= s.minAge && age <= s.maxAge);
}

/** Days of a month, 1 to 12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

/** «2014-05-14» → parts, or undefined if it is not a real date. */
export function parseDate(value: string | undefined): DateParts | undefined {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day };
}

export function formatDate({ year, month, day }: DateParts): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The same date with another month or year: the day shrinks to fit (31 March → 30 April). */
export function withParts(date: DateParts, change: Partial<DateParts>): DateParts {
  const next = { ...date, ...change };
  return { ...next, day: Math.min(next.day, daysInMonth(next.year, next.month)) };
}
