/** What happens to a value in a proposed change. Always said with a word, never only with colour. */
export type ChangeKind = "same" | "changed" | "added" | "removed";

const clean = (value: string | undefined) => value?.trim() || undefined;

export function changeKind(current: string | undefined, proposed: string | undefined): ChangeKind {
  const [before, after] = [clean(current), clean(proposed)];
  if (before === after) return "same";
  if (before === undefined) return "added";
  return after === undefined ? "removed" : "changed";
}
