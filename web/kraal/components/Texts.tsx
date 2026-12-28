"use client";

import { createContext, useCallback, useContext } from "react";
import { catalogue, type Locale, type Translate } from "@/lib/i18n";

const LocaleContext = createContext<Locale>("es-ES");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

/** The texts, in the person's language or the one it falls back to. */
export function useTexts(): Translate {
  const locale = useContext(LocaleContext);
  return useCallback((key, values) => catalogue.text(key, locale, values), [locale]);
}

/** The language the texts are really in: dates and amounts are written in it too. */
export function useTextsLocale(): Locale {
  return catalogue.documentLanguage(useContext(LocaleContext));
}
