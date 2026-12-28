"use client";

import Link from "next/link";
import type { CurrentTerms } from "@/lib/access";
import { useT } from "./Locale";
import s from "@/app/account.module.css";

/** «Lee las condiciones y cómo cuidamos tus datos.», under the box that accepts the terms. */
export function LegalLinks({ terms }: { terms?: CurrentTerms }) {
  const t = useT();
  return (
    <p className={s.legal}>
      {t("signUp.legalBefore")}
      <Link href={terms?.termsUrl ?? "/condiciones"}>{t("signUp.legalTerms")}</Link>
      {t("signUp.legalAnd")}
      <Link href={terms?.privacyUrl ?? "/privacidad"}>{t("signUp.legalPrivacy")}</Link>
      {t("signUp.legalAfter")}
    </p>
  );
}
