/** Whom something is for: the whole group, or some of its sections. */
export interface ChosenSections {
  /** Everybody, also whoever joins later in a new section. Otherwise, only the chosen ones. */
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
}

/** What was marked before choosing everybody does not count. */
export const sameSections = (a: ChosenSections, b: ChosenSections) =>
  a.isForAll === b.isForAll && (a.isForAll || (a.sectionIds.size === b.sectionIds.size && [...a.sectionIds].every((id) => b.sectionIds.has(id))));
