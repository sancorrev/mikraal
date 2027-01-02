import { addDays } from "../activities/days";
import { yearAfter } from "../dates";
import type { NewRound, Round, RoundChange, RoundDesk } from "./types";

/** Limits of the contract. */
export const NAME_LENGTH = 40;
const MOST_MONTHS = 13;
const MOST_PLACES = 999;

/** A round while it is written. Empty places are no cap. */
export interface RoundDraft {
  name: string;
  validFrom: string;
  validTo: string;
  renewalDeadline: string;
  /** By section. */
  places: Readonly<Record<string, string>>;
}

const placesOf = ({ capacities }: Round) => Object.fromEntries(capacities.map(({ section, capacity }) => [section.id, capacity === undefined ? "" : String(capacity)]));

export const draftOf = (round: Round): RoundDraft => ({
  name: round.name,
  validFrom: round.validFrom,
  validTo: round.validTo,
  renewalDeadline: round.renewalDeadline ?? "",
  places: placesOf(round),
});

/** «2026–27» is followed by «2027–28». Any other name is for whoever writes it. */
export function nextName(name: string): string {
  const [, from, dash, to] = /^(\d{4})(\D)(\d{2}|\d{4})$/.exec(name) ?? [];
  if (!from || !dash || !to) return "";
  return `${Number(from) + 1}${dash}${String(Number(to) + 1).slice(-to.length).padStart(to.length, "0")}`;
}

/** A year that starts when the last one ends, with today's places. Until when to renew is decided by whoever opens it. */
export function nextRound(open: Round, last: Round): RoundDraft {
  const validFrom = addDays(last.validTo, 1);
  return { name: nextName(last.name), validFrom, validTo: addDays(yearAfter(validFrom), -1), renewalDeadline: "", places: placesOf(open) };
}

/** The same day some months later, or the last one of that month. */
function monthsAfter(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const lastOfMonth = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + count, Math.min(date, lastOfMonth))).toISOString().slice(0, 10);
}

export type RoundGap = "no-name" | "no-start" | "no-end" | "end-before-start" | "too-long" | "no-deadline" | "past-deadline" | "late-deadline" | "wrong-places";
export interface MissingInRound {
  /** Of a section, its id. */
  field: keyof Omit<RoundDraft, "places"> | (string & {});
  gap: RoundGap;
}

const written = (places: string | undefined) => (places ?? "").trim();
const isPlaces = (places: string) => places === "" || (/^\d{1,3}$/.test(places) && Number(places) <= MOST_PLACES);

/** The first thing to put right, in the order of the form. */
export function roundGap({ name, validFrom, validTo, renewalDeadline, places }: RoundDraft, sectionIds: readonly string[], today: string): MissingInRound | undefined {
  if (!name.trim()) return { field: "name", gap: "no-name" };
  if (!validFrom) return { field: "validFrom", gap: "no-start" };
  if (!validTo) return { field: "validTo", gap: "no-end" };
  if (validTo <= validFrom) return { field: "validTo", gap: "end-before-start" };
  if (validTo > monthsAfter(validFrom, MOST_MONTHS)) return { field: "validTo", gap: "too-long" };
  if (!renewalDeadline) return { field: "renewalDeadline", gap: "no-deadline" };
  if (renewalDeadline < today) return { field: "renewalDeadline", gap: "past-deadline" };
  if (renewalDeadline > validTo) return { field: "renewalDeadline", gap: "late-deadline" };
  const wrong = sectionIds.find((id) => !isPlaces(written(places[id])));
  return wrong ? { field: wrong, gap: "wrong-places" } : undefined;
}

const contentOf = ({ places, name, ...dates }: RoundDraft): Omit<RoundChange, "version"> => ({
  ...dates,
  name: name.trim(),
  sections: Object.entries(places).map(([sectionId, one]) => ({ sectionId, capacity: written(one) === "" ? null : Number(one) })),
});
export const newRoundOf = (id: string, draft: RoundDraft): NewRound => ({ id, ...contentOf(draft) });
/** Over the round as it was read: if it has changed since, the server says so and saves nothing. */
export const changeOf = (draft: RoundDraft, { version }: Pick<Round, "version">): RoundChange => ({ version, ...contentOf(draft) });

const isSame = (one: RoundDraft, other: RoundDraft) => {
  const plain = (draft: RoundDraft) => {
    const { sections = [], ...rest } = contentOf(draft);
    return JSON.stringify([rest.name, rest.validFrom, rest.validTo, rest.renewalDeadline, sections.map(({ sectionId, capacity }) => `${sectionId} ${capacity}`).sort()]);
  };
  return plain(one) === plain(other);
};

/**
 * Plans it. Asked again with the same id the server gives back the one it has, as it was first written: if that is not
 * what is written now, it is changed.
 */
export async function plan(desk: Pick<RoundDesk, "create" | "change">, id: string, draft: RoundDraft): Promise<Round> {
  const made = await desk.create(newRoundOf(id, draft));
  return isSame(draftOf(made), draft) ? made : desk.change(id, changeOf(draft, made));
}

/** What was written over `before`, put over how the round is now: only what was touched stays as written. */
export function rebased(draft: RoundDraft, before: Round, now: Round): RoundDraft {
  const [old, next] = [draftOf(before), draftOf(now)];
  const own = (field: keyof Omit<RoundDraft, "places">) => (draft[field] === old[field] ? next[field] : draft[field]);
  return {
    name: own("name"),
    validFrom: own("validFrom"),
    validTo: own("validTo"),
    renewalDeadline: own("renewalDeadline"),
    places: Object.fromEntries(Object.entries(next.places).map(([id, places]) => [id, draft.places[id] === old.places[id] ? places : (draft.places[id] ?? places)])),
  };
}
