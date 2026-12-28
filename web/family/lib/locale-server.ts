import { cookies } from "next/headers";
import { isLocale, type Locale } from "@mikraal/common/i18n";
import { LOCALE_COOKIE } from "./locale";

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : "es-ES";
}
