import { centsOf, writtenAmount } from "../money";
import { sameSections } from "../sections";
import { instalmentsOf, latePart, partGap, partsOf, repriced, type MissingInParts, type PartDraft, type PartGap } from "./parts";
import type { Activity, ActivityDates, ActivityEdit, ActivityType, ManagesFor, NewActivity, SignUpConditions, Unsaved, WaitlistOrder } from "./types";

/** Limits of the contract. */
export const LENGTHS = { title: 120, description: 4000, whatToBring: 2000, place: 200, details: 2000 } as const;
export const TYPES = ["meeting", "outing", "camp", "general", "council"] as const satisfies readonly ActivityType[];
export const OFFER_HOURS = [24, 48, 72] as const;
const MOST_PLACES = 1000;

/** What is being written, as it is in the fields. */
export interface ActivityDraft {
  type: ActivityType;
  title: string;
  description: string;
  whatToBring: string;
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  place: string;
  takesSignUps: boolean;
  until: string;
  places: string;
  price: string;
  /** Empty: it is paid at once. */
  parts: readonly PartDraft[];
  waitlist: WaitlistOrder;
  offerHours: number;
  details: string;
}

export const EMPTY_DRAFT: ActivityDraft = {
  type: "outing",
  title: "",
  description: "",
  whatToBring: "",
  isForAll: false,
  sectionIds: new Set(),
  startDate: "",
  startTime: "",
  endDate: "",
  endTime: "",
  place: "",
  takesSignUps: true,
  until: "",
  places: "",
  price: "",
  parts: [],
  waitlist: "arrival",
  offerHours: 48,
  details: "",
};

export function draftOf({ dates, signUp, ...activity }: Activity): ActivityDraft {
  return {
    type: activity.type,
    title: activity.title,
    description: activity.description ?? "",
    whatToBring: activity.whatToBring ?? "",
    isForAll: activity.allSections,
    sectionIds: new Set(activity.sections.map(({ id }) => id)),
    startDate: dates.startDate,
    startTime: dates.startTime ?? "",
    endDate: dates.endDate,
    endTime: dates.endTime ?? "",
    place: activity.place ?? "",
    takesSignUps: signUp !== undefined,
    until: signUp?.until ?? "",
    places: signUp?.places === undefined ? "" : String(signUp.places),
    price: signUp?.priceCents ? writtenAmount(signUp.priceCents) : "",
    parts: partsOf(signUp),
    waitlist: signUp?.waitlist ?? "arrival",
    offerHours: signUp?.offerHours ?? EMPTY_DRAFT.offerHours,
    details: signUp?.authorizationDetails ?? "",
  };
}

/** A council is only the kraal's: nobody signs up for it. */
export const takesSignUps = ({ type, takesSignUps }: Pick<ActivityDraft, "type" | "takesSignUps">) => takesSignUps && type !== "council";

export const isPlaces = (places: string) => /^\d+$/.test(places.trim()) && Number(places) >= 1 && Number(places) <= MOST_PLACES;

export type ActivityGap =
  | "no-sections" | "no-title" | "no-start" | "no-end" | "end-before-start" | "no-start-time" | "end-time-before-start"
  | "no-place" | "late-until" | "not-places" | "fewer-places" | "not-price"
  | "past" | "started" | "past-until"
  | PartGap;
/** The field each thing is missing in. */
export const FIELD_OF = {
  "no-sections": "sections",
  "no-title": "title",
  "no-start": "startDate",
  "no-end": "endDate",
  "end-before-start": "endDate",
  "no-start-time": "startTime",
  "end-time-before-start": "endTime",
  "no-place": "place",
  "late-until": "until",
  "not-places": "places",
  "fewer-places": "places",
  "not-price": "price",
  past: "endDate",
  started: "startDate",
  "past-until": "until",
} as const satisfies Record<Exclude<ActivityGap, PartGap>, string>;

/** What is missing, and the field to go to. */
export interface MissingInActivity {
  gap: ActivityGap;
  field: string;
}
type Gap = Exclude<ActivityGap, PartGap>;
const missing = (gap: Gap | undefined): MissingInActivity | undefined => gap && { gap, field: FIELD_OF[gap] };

function datesGap({ startDate, startTime, endDate, endTime }: ActivityDraft): Gap | undefined {
  if (!startDate) return "no-start";
  if (endTime && !startTime) return "no-start-time";
  if (!endDate) return "no-end";
  if (endDate < startDate) return "end-before-start";
  return endTime && endDate === startDate && endTime <= startTime ? "end-time-before-start" : undefined;
}

/** What it costs only counts if it costs something. */
const chargedIn = ({ price, parts }: Pick<ActivityDraft, "price" | "parts">) => (centsOf(price) ? parts : []);

function signUpGap(draft: ActivityDraft, held: number): MissingInActivity | MissingInParts | undefined {
  const { startDate, endDate, place, until, places, price } = draft;
  if (!place.trim()) return missing("no-place");
  if (until && until > startDate) return missing("late-until");
  if (places.trim() && !isPlaces(places)) return missing("not-places");
  if (places.trim() && Number(places) < held) return missing("fewer-places");
  return centsOf(price) === undefined ? missing("not-price") : partGap(chargedIn(draft), price, endDate);
}

/** The first thing that is missing to save it, in the order of the form. `held` are the places nobody can take away. */
export function activityGap(draft: ActivityDraft, held = 0): MissingInActivity | undefined {
  if (!draft.isForAll && draft.sectionIds.size === 0) return missing("no-sections");
  if (!draft.title.trim()) return missing("no-title");
  return missing(datesGap(draft)) ?? (takesSignUps(draft) ? signUpGap(draft, held) : undefined);
}

/** What only matters when the families are going to see it: that it is still in time. `today` is the group's. */
export const lateGap = (draft: ActivityDraft, today: string) => lateGapOf(draft, undefined, today);

/** For one that they already see (`before`), what does not change is not in the way, even if its day went by. */
export function lateGapOf(draft: ActivityDraft, before: ActivityDraft | undefined, today: string): MissingInActivity | undefined {
  const takes = takesSignUps(draft);
  const startsTaking = before !== undefined && takes && !takesSignUps(before);
  const isSameDates = before !== undefined && !startsTaking && draft.startDate === before.startDate && draft.endDate === before.endDate;
  if (!isSameDates && draft.endDate < today) return missing("past");
  if (!takes) return undefined;
  if (!isSameDates && draft.startDate < today) return missing("started");
  const isSameUntil = before !== undefined && !startsTaking && draft.until === before.until;
  if (draft.until && draft.until < today && !isSameUntil) return missing("past-until");
  return latePart(chargedIn(draft), today, before?.parts);
}

const text = (written: string) => written.trim() || undefined;

const datesOf = ({ startDate, startTime, endDate, endTime }: ActivityDraft): ActivityDates => ({
  startDate,
  startTime: text(startTime),
  endDate,
  endTime: text(endTime),
});

const conditionsOf = (draft: ActivityDraft): SignUpConditions => ({
  until: text(draft.until),
  priceCents: centsOf(draft.price) ?? 0,
  instalments: instalmentsOf(chargedIn(draft)),
  places: draft.places.trim() ? Number(draft.places) : undefined,
  waitlist: draft.waitlist,
  offerHours: draft.offerHours,
  authorizationDetails: text(draft.details),
});

const contentOf = (draft: ActivityDraft) => ({
  type: draft.type,
  title: draft.title.trim(),
  description: text(draft.description),
  whatToBring: text(draft.whatToBring),
  allSections: draft.isForAll,
  sectionIds: draft.isForAll ? [] : [...draft.sectionIds],
  dates: datesOf(draft),
  place: text(draft.place),
  signUp: takesSignUps(draft) ? conditionsOf(draft) : undefined,
});

export const newActivityOf = (id: string, draft: ActivityDraft): NewActivity => ({ id, ...contentOf(draft) });
export const editOf = (version: number, draft: ActivityDraft): ActivityEdit => ({ version, ...contentOf(draft) });
/** Changing only how many places there are, that is what is most often done when a list fills up. */
export const withPlaces = (activity: Activity, places: string): ActivityEdit => editOf(activity.version, { ...draftOf(activity), places });

/** Whether saving one would leave it like the other. */
export function isSameDraft(one: ActivityDraft, other: ActivityDraft): boolean {
  const said = (draft: ActivityDraft) => {
    const { sectionIds, ...rest } = contentOf(draft);
    return JSON.stringify([rest, sectionIds.sort()]);
  };
  return said(one) === said(other);
}

/** What one is first written with: whoever prepares them for one section does not have to choose it. */
export const firstDraft = ({ allSections, sections }: ManagesFor): ActivityDraft =>
  !allSections && sections.length === 1 ? { ...EMPTY_DRAFT, sectionIds: new Set(sections.map(({ id }) => id)) } : EMPTY_DRAFT;

const HAS_NO_SIGN_UP: readonly ActivityType[] = ["meeting", "council"];

/** What changes with something else: a meeting usually takes no sign-ups, and nothing ends before it starts. */
export function withChange(draft: ActivityDraft, part: Partial<ActivityDraft>): ActivityDraft {
  const next = { ...draft, ...part };
  if (part.type && HAS_NO_SIGN_UP.includes(part.type) !== HAS_NO_SIGN_UP.includes(draft.type)) next.takesSignUps = !HAS_NO_SIGN_UP.includes(part.type);
  if (part.price !== undefined) next.parts = repriced(draft.parts, draft.price, part.price);
  // Until somebody says another, it ends the day it starts.
  if (part.startDate && (!draft.endDate || draft.endDate === draft.startDate || draft.endDate < part.startDate)) next.endDate = part.startDate;
  return next;
}

const isSameValue = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/** Somebody else has saved meanwhile: what was written here stays, and the rest is as they have left it. */
export function rebased(draft: ActivityDraft, before: Activity, now: Activity): ActivityDraft {
  const [old, next] = [draftOf(before), draftOf(now)];
  const isOut = now.status === "published";
  const fixed: readonly (keyof ActivityDraft)[] = isOut ? ["type", ...(now.signUp ? (["takesSignUps"] as const) : [])] : [];
  const own = (Object.keys(old) as (keyof ActivityDraft)[]).filter((key) => key !== "isForAll" && key !== "sectionIds" && !fixed.includes(key) && !isSameValue(draft[key], old[key]));
  const { isForAll, sectionIds } = isOut || sameSections(draft, old) ? next : draft;
  return { ...next, ...Object.fromEntries(own.map((key) => [key, draft[key]])), isForAll, sectionIds };
}

/** What the authorization needs to be written; without all of it there is still nothing to read. */
export function unsavedOf(draft: ActivityDraft, activityId?: string): Unsaved | undefined {
  const [title, place] = [text(draft.title), text(draft.place)];
  if (!takesSignUps(draft) || !title || !place || datesGap(draft)) return undefined;
  return { activityId, title, dates: datesOf(draft), place, authorizationDetails: text(draft.details) };
}
