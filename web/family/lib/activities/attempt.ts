import { uuidv7 } from "../uuid";

/**
 * An id for each thing that is asked for, that stays the same while it is the same thing: pressing again after a lost
 * answer sends it again, and the server keeps one signup and one signature.
 */
export class AttemptIds {
  private readonly ids = new Map<string, string>();

  of(...what: readonly string[]): string {
    const key = what.join("/");
    const id = this.ids.get(key) ?? uuidv7();
    this.ids.set(key, id);
    return id;
  }
}

/** Every way of choosing `size` of them, in their order: who goes when there are fewer places than people. */
export function choicesOf<T>(all: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return all.flatMap((one, i) => choicesOf(all.slice(i + 1), size - 1).map((rest) => [one, ...rest]));
}
