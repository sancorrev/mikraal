import type { Activity, ActivityDates, ActivityEdit, ActivityType, NewActivity, SignUpConditions, Unsaved, WaitlistOrder } from "./types";

/** Limits of the contract. */
export const LENGTHS = { title: 120, description: 4000, whatToBring: 2000, place: 200, details: 2000 } as const;
export const TYPES = ["meeting", "outing", "camp", "general", "council"] as const satisfies readonly ActivityType[];
export const OFFER_HOURS = [24, 48, 72] as const;
const [MOST_PLACES, MOST_CENTS] = [1000, 1_000_000];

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
  waitlist: "arrival",
  offerHours: 48,
  details: "",
};

const euros = (cents: number) => (cents === 0 ? "" : cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ","));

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
    price: euros(signUp?.priceCents ?? 0),
    waitlist: signUp?.waitlist ?? "arrival",
    offerHours: signUp?.offerHours ?? EMPTY_DRAFT.offerHours,
    details: signUp?.authorizationDetails ?? "",
  };
}

/** A council is only the kraal's: nobody signs up for it. */
export const takesSignUps = ({ type, takesSignUps }: Pick<ActivityDraft, "type" | "takesSignUps">) => takesSignUps && type !== "council";

/** «18», «18,5» or «18.50» in cents; empty is free. `undefined` if it is not a price. */
export function centsOf(price: string): number | undefined {
  const written = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(price.trim() || "0");
  if (!written) return undefined;
  const cents = Number(written[1]) * 100 + Number((written[2] ?? "").padEnd(2, "0"));
  return cents <= MOST_CENTS ? cents : undefined;
}

const isPlaces = (places: string) => /^\d+$/.test(places.trim()) && Number(places) >= 1 && Number(places) <= MOST_PLACES;

export type ActivityGap =
  | "no-sections" | "no-title" | "no-start" | "no-end" | "end-before-start" | "no-start-time" | "end-time-before-start"
  | "no-place" | "late-until" | "not-places" | "not-price"
  | "past" | "started" | "past-until";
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
  "not-price": "price",
  past: "endDate",
  started: "startDate",
  "past-until": "until",
} as const satisfies Record<ActivityGap, string>;
export type ActivityField = (typeof FIELD_OF)[ActivityGap];

function datesGap({ startDate, startTime, endDate, endTime }: ActivityDraft): ActivityGap | undefined {
  if (!startDate) return "no-start";
  if (endTime && !startTime) return "no-start-time";
  if (!endDate) return "no-end";
  if (endDate < startDate) return "end-before-start";
  return endTime && endDate === startDate && endTime <= startTime ? "end-time-before-start" : undefined;
}

function signUpGap({ startDate, place, until, places, price }: ActivityDraft): ActivityGap | undefined {
  if (!place.trim()) return "no-place";
  if (until && until > startDate) return "late-until";
  if (places.trim() && !isPlaces(places)) return "not-places";
  return centsOf(price) === undefined ? "not-price" : undefined;
}

/** The first thing that is missing to save it, in the order of the form. */
export function activityGap(draft: ActivityDraft): ActivityGap | undefined {
  if (!draft.isForAll && draft.sectionIds.size === 0) return "no-sections";
  if (!draft.title.trim()) return "no-title";
  return datesGap(draft) ?? (takesSignUps(draft) ? signUpGap(draft) : undefined);
}

/** What only matters when the families are going to see it: that it is still in time. `today` is the group's. */
export function lateGap(draft: ActivityDraft, today: string): ActivityGap | undefined {
  if (draft.endDate < today) return "past";
  if (!takesSignUps(draft)) return undefined;
  if (draft.startDate < today) return "started";
  return draft.until && draft.until < today ? "past-until" : undefined;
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

/** What the authorization needs to be written; without all of it there is still nothing to read. */
export function unsavedOf(draft: ActivityDraft, activityId?: string): Unsaved | undefined {
  const [title, place] = [text(draft.title), text(draft.place)];
  if (!takesSignUps(draft) || !title || !place || datesGap(draft)) return undefined;
  return { activityId, title, dates: datesOf(draft), place, authorizationDetails: text(draft.details) };
}
