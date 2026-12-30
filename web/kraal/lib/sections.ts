import { toggled } from "./selection";

/** Whom something is for: the whole group, or some of its sections. */
export interface ChosenSections {
  /** Everybody, also whoever joins later in a new section. Otherwise, only the chosen ones. */
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
}

/** What was marked before choosing everybody does not count. */
export const sameSections = (a: ChosenSections, b: ChosenSections) =>
  a.isForAll === b.isForAll && (a.isForAll || (a.sectionIds.size === b.sectionIds.size && [...a.sectionIds].every((id) => b.sectionIds.has(id))));

/** Marks or unmarks one. With all of them marked it is for everybody, if it can be; unmarking one leaves the rest. */
export function withSection({ isForAll, sectionIds }: ChosenSections, id: string, everyId: readonly string[], canBeForAll: boolean): ChosenSections {
  const next = toggled(isForAll ? new Set(everyId) : sectionIds, id);
  return canBeForAll && everyId.every((one) => next.has(one)) ? { isForAll: true, sectionIds: new Set() } : { isForAll: false, sectionIds: next };
}
