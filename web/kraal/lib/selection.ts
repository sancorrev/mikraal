/** Multiple selection of a table, by row id. Only what is in view counts: nobody acts on rows they cannot see. */
export type Selection = ReadonlySet<string>;

export const inView = (selection: Selection, ids: readonly string[]): string[] => ids.filter((id) => selection.has(id));

export function toggled(selection: Selection, id: string): Selection {
  const next = new Set(selection);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** `true`, `false`, or `"indeterminate"` with only some: what the header's checkbox shows. */
export function allState(selection: Selection, ids: readonly string[]): boolean | "indeterminate" {
  const count = inView(selection, ids).length;
  if (count === 0) return false;
  return count === ids.length || "indeterminate";
}

/** The header's checkbox: with all of them selected, none; otherwise, all. */
export const allToggled = (selection: Selection, ids: readonly string[]): Selection =>
  new Set(allState(selection, ids) === true ? [] : ids);
