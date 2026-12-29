import type { GroupSettings, SettingsChange } from "./types";

/** Limit of the contract. */
export const MOST_PLACES = 500;

/** The cap of a section while it is written. Having none and having zero places are different things. */
export interface CapDraft {
  isCapped: boolean;
  written: string;
}

export interface SettingsDraft extends Pick<GroupSettings, "visibility" | "enrollmentOpen" | "askSchool"> {
  /** By section. */
  caps: Readonly<Record<string, CapDraft>>;
}

export const draftOf = ({ visibility, enrollmentOpen, askSchool, sections }: GroupSettings): SettingsDraft => ({
  visibility,
  enrollmentOpen,
  askSchool,
  caps: Object.fromEntries(sections.map(({ section, capacity }) => [section.id, { isCapped: capacity !== undefined, written: capacity === undefined ? "" : String(capacity) }])),
});

/** The places written: `undefined` without a cap, `null` if what is written is not a number of places. */
export function placesOf({ isCapped, written }: CapDraft): number | undefined | null {
  if (!isCapped) return undefined;
  const clean = written.trim();
  return /^\d{1,3}$/.test(clean) && Number(clean) <= MOST_PLACES ? Number(clean) : null;
}

/** The first section whose places are not a number. */
export const wrongCap = (draft: SettingsDraft, { sections }: GroupSettings): string | undefined =>
  sections.map(({ section }) => section.id).find((id) => draft.caps[id] && placesOf(draft.caps[id]) === null);

/** What has been changed, one by one, to say it before saving. */
export type SettingChanged =
  | { what: "visibility" | "enrollmentOpen" | "askSchool" }
  | { what: "capacity"; section: string; before: number | undefined; after: number | undefined };

export function changesOf(base: GroupSettings, draft: SettingsDraft): SettingChanged[] {
  const simple = (["visibility", "enrollmentOpen", "askSchool"] as const).filter((what) => draft[what] !== base[what]);
  const caps = base.sections.flatMap(({ section, capacity: before }): SettingChanged[] => {
    const cap = draft.caps[section.id];
    const after = cap ? (placesOf(cap) ?? undefined) : before;
    return after === before ? [] : [{ what: "capacity", section: section.id, before, after }];
  });
  return [...simple.map((what) => ({ what })), ...caps];
}

/** What is sent: the two the contract always wants, and of the rest only what changes. */
export function changeOf(base: GroupSettings, draft: SettingsDraft): SettingsChange {
  const changes = changesOf(base, draft);
  const capacities = changes.flatMap((one) => (one.what === "capacity" ? [{ sectionId: one.section, capacity: one.after }] : []));
  return {
    visibility: draft.visibility,
    enrollmentOpen: draft.enrollmentOpen,
    askSchool: changes.some(({ what }) => what === "askSchool") ? draft.askSchool : undefined,
    capacities: capacities.length > 0 ? capacities : undefined,
  };
}

/** What was being changed, over what somebody else has saved meanwhile: only what was touched here stays. */
export function rebased(draft: SettingsDraft, base: GroupSettings, latest: GroupSettings): SettingsDraft {
  const [before, now] = [draftOf(base), draftOf(latest)];
  const kept = <Key extends "visibility" | "enrollmentOpen" | "askSchool">(key: Key) => (draft[key] === before[key] ? now[key] : draft[key]);
  const isTouched = (id: string) => draft.caps[id]?.isCapped !== before.caps[id]?.isCapped || draft.caps[id]?.written !== before.caps[id]?.written;
  return {
    visibility: kept("visibility"),
    enrollmentOpen: kept("enrollmentOpen"),
    askSchool: kept("askSchool"),
    caps: Object.fromEntries(Object.entries(now.caps).map(([id, cap]) => [id, isTouched(id) ? (draft.caps[id] ?? cap) : cap])),
  };
}

/** Whether what can be changed here is the same. The places taken move on their own: they do not count. */
export const isSame = (a: GroupSettings, b: GroupSettings): boolean => changesOf(a, draftOf(b)).length === 0;
