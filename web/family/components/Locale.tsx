"use client";

import { createContext, useCallback, useContext } from "react";
import { t, type Locale, type MessageKey } from "@mikraal/common/i18n";

const LocaleContext = createContext<Locale>("es-ES");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

/** The catalogue in the person's language, with the fallbacks of the common package. */
export function useT() {
  const locale = useLocale();
  return useCallback((key: MessageKey, values?: Record<string, string | number>) => t(key, locale, values), [locale]);
}
