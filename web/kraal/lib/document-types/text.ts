import { fallbackChain, LOCALES, type Locale } from "@mikraal/common/i18n";
import type { Schemas } from "../api/client";
import type { DocumentType, NewTextVersion, TextVersion, TextWordings } from "./types";

/** Limit of the contract. */
export const WORDING_LENGTH = 50_000;

/** Spanish is always there: the others fall back to it. */
export const REFERENCE = "es-ES" satisfies Locale;

/** Who the text speaks as: the guardian of a minor, an adult for themselves, or a relative for an adult. */
export const WORDINGS = ["guardian", "adult", "onBehalf"] as const;
export type Wording = (typeof WORDINGS)[number];

/** What is being written, by language and wording. Empty, it is not there. */
export type TextDraft = Readonly<Partial<Record<Locale, Readonly<Partial<Record<Wording, string>>>>>>;

/** It starts from what is published, so that a new version only changes what has to change. */
export const textDraftOf = (version: TextVersion | undefined): TextDraft =>
  Object.fromEntries((version?.texts ?? []).map(({ language, guardian, adult, onBehalf }) => [language, { guardian, adult, onBehalf }]));

export const written = (draft: TextDraft, language: Locale, wording: Wording) => draft[language]?.[wording] ?? "";

export const withText = (draft: TextDraft, language: Locale, wording: Wording, text: string): TextDraft => ({
  ...draft,
  [language]: { ...draft[language], [wording]: text },
});

const isWritten = (draft: TextDraft, language: Locale) => WORDINGS.some((wording) => written(draft, language, wording).trim() !== "");

export const isSameText = (a: TextDraft, b: TextDraft) =>
  LOCALES.every((language) => WORDINGS.every((wording) => written(a, language, wording) === written(b, language, wording)));

/** Whether the type reaches the rovers, where there are adults. A section with nobody in it may not be known. */
export type Reach = "yes" | "no" | "unknown";

export function reachesAdults({ allSections, sectionIds = [] }: DocumentType["appliesTo"], known: readonly Schemas["SectionSummary"][]): Reach {
  if (allSections) return "yes";
  const sections = sectionIds.map((id) => known.find((section) => section.id === id));
  if (sections.some((section) => section?.type === "rovers")) return "yes";
  return sections.includes(undefined) ? "unknown" : "no";
}

/** The wordings that are written: those for adults only if they can be needed, or if there are some already. */
export const wordingsFor = (reach: Reach, draft: TextDraft): readonly Wording[] =>
  WORDINGS.filter((wording) => wording === "guardian" || reach !== "no" || LOCALES.some((language) => written(draft, language, wording).trim() !== ""));

export interface TextGap {
  language: Locale;
  wording: Wording;
}

/** The first wording that is missing. Each language that is started has to be finished; Spanish, always. */
export function textGap(draft: TextDraft, reach: Reach): TextGap | undefined {
  const needed = WORDINGS.filter((wording) => wording === "guardian" || reach === "yes");
  for (const language of LOCALES) {
    if (language !== REFERENCE && !isWritten(draft, language)) continue;
    const wording = needed.find((one) => written(draft, language, one).trim() === "");
    if (wording) return { language, wording };
  }
  return undefined;
}

/** What is published, exactly as it was written: the families sign those words. */
export function versionOf(id: string, draft: TextDraft, requiresNewSignature: boolean): NewTextVersion {
  const texts = LOCALES.filter((language) => isWritten(draft, language)).map((language): TextWordings => {
    const own = (wording: Wording) => written(draft, language, wording);
    return {
      language,
      guardian: own("guardian"),
      ...(own("adult").trim() && { adult: own("adult") }),
      ...(own("onBehalf").trim() && { onBehalf: own("onBehalf") }),
    };
  });
  return { id, requiresNewSignature, texts };
}

/** What a family reads when the group has not written their language: Valencian falls to Catalan, and any to Spanish. */
export const servedLanguage = (draft: TextDraft, language: Locale, wording: Wording): Locale =>
  fallbackChain(language).find((one) => written(draft, one, wording).trim() !== "") ?? REFERENCE;

/**
 * The paragraphs as the families' app draws them. A blank line separates them; a single line break is only where the
 * source was cut, except before a list item. It is always text: nothing in it is taken as HTML.
 */
export const paragraphs = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((one) => one.trim().replace(/[ \t]*\n(?!\s*(?:[-–•*]|\d+[.)])\s)[ \t]*/g, " "))
    .filter(Boolean);
