import type { SignableText } from "./types";

/** Only children with the same text, version, language and wording are signed for together (package 06). */
const identity = (t: SignableText) => [t.versionId, t.language, t.wording, t.sha256].join("/");

export function groupByText(texts: readonly SignableText[]): SignableText[][] {
  const groups = new Map<string, SignableText[]>();
  for (const text of texts) groups.set(identity(text), [...(groups.get(identity(text)) ?? []), text]);
  return [...groups.values()];
}

/**
 * The paragraphs of a text, to read it. A blank line separates them; a single line break inside one is only where the
 * source was cut, except before a list item. Words, order and punctuation are never touched.
 */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim().replace(/[ \t]*\n(?!\s*(?:[-–•*]|\d+[.)])\s)[ \t]*/g, " "))
    .filter(Boolean);
}
