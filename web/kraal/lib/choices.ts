/** What a list can be filtered by, when the choices are the ones that appear in it. */
export interface Choice {
  id: string;
  name: string;
}

export const EVERY = "all";

/** Each one once, in the order they appear. */
export const choicesOf = <One extends Choice>(items: readonly (One | undefined)[]): One[] =>
  [...new Map(items.flatMap((item) => (item ? [[item.id, item] as const] : []))).values()];

/** What was filtered by may have run out: then everything is seen again. */
export const inUse = (value: string, choices: readonly Choice[]) => (choices.some(({ id }) => id === value) ? value : EVERY);
