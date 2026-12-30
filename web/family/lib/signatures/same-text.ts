import type { ShownText } from "./types";

/** Only children with the same text, version, language and wording are signed for together (package 06). */
const identity = (t: ShownText) => [t.versionId, t.language, t.wording, t.sha256].join("/");

export function groupByText<T extends ShownText>(texts: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const text of texts) groups.set(identity(text), [...(groups.get(identity(text)) ?? []), text]);
  return [...groups.values()];
}

/**
 * The paragraphs of a text, to read it. A blank line separates them; a single line break inside one is only where the
 * source was cut, except before a list item or a line with its own label, such as «Lugar: …». Words, order and punctuation are never touched.
 */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim().replace(/[ \t]*\n(?!\s*(?:(?:[-–•*]|\d+[.)])\s|\p{Lu}[\p{L} ]{0,20}:\s))[ \t]*/gu, " "))
    .filter(Boolean);
}
