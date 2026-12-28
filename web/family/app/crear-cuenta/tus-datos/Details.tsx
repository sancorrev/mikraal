"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { LOCALES, type Locale, type MessageKey } from "@mikraal/common/i18n";
import { Checkbox, Field, OptionGroup } from "@/components/controls";
import { LegalLinks } from "@/components/LegalLinks";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Headline, Notice, SquareLink, StepBar, Subtitle } from "@/components/ui";
import { access, type CurrentTerms } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { LOCALE_COOKIE } from "@/lib/locale";
import { useAccessState } from "@/lib/useAccessState";
import s from "../../account.module.css";

const LANG_ATTR: Record<Locale, string> = { "es-ES": "es", "ca-ES": "ca", "ca-ES-valencia": "ca-valencia", "eu-ES": "eu" };
const OPTIONS = LOCALES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l], lang: LANG_ATTR[l] }));

/** Sets the app language at once: the next render already uses it. */
function applyLanguage(locale: Locale) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${60 * 60 * 24 * 400}; SameSite=Lax${secure}`;
}

type Errors = Partial<Record<"name" | "surnames" | "phone", MessageKey>>;

/**
 * 05 · Tus datos. The language applies as soon as it is chosen. Coming from the provider's pages, which do not ask for it,
 * the account is created here: being an adult and the terms, with the two boxes of 03.
 */
export function Details() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { state, failed } = useAccessState(["signup", "details", "signed-in"]);
  const [name, setName] = useState("");
  const [surnames, setSurnames] = useState("");
  const [phone, setPhone] = useState("");
  // Chosen here at once; the rest of the app follows when the server has rendered it again.
  const [language, setLanguage] = useState<Locale>(locale);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<MessageKey>();
  const signup = state?.stage === "signup";
  const [adult, setAdult] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [terms, setTerms] = useState<CurrentTerms>();

  useEffect(() => {
    if (signup) access.terms().then(setTerms, () => {});
  }, [signup]);

  useEffect(() => {
    if (!state?.account) return;
    setName((v) => v || state.account?.name || "");
    setSurnames((v) => v || state.account?.surnames || "");
    setPhone((v) => v || state.account?.phone || "");
  }, [state]);

  const chooseLanguage = (value: Locale) => {
    setLanguage(value);
    applyLanguage(value);
    router.refresh();
  };

  const submit = async () => {
    if (busy || (signup && !(adult && accepted))) return;
    const cleanPhone = phone.trim();
    const next: Errors = {
      name: name.trim() ? undefined : "errors.required",
      surnames: surnames.trim() ? undefined : "errors.required",
      phone: cleanPhone && !/^\+?[0-9 ]{9,20}$/.test(cleanPhone) ? "details.phoneInvalid" : undefined,
    };
    setErrors(next);
    setError(undefined);
    if (next.name || next.surnames || next.phone) return;
    setBusy(true);
    try {
      const acceptance = signup ? { adult, termsVersion: (terms ?? (await access.terms())).version } : undefined;
      const saved = await access.saveDetails(
        { name: name.trim(), surnames: surnames.trim(), phone: cleanPhone || undefined, language },
        acceptance,
      );
      router.push(saved.returnTo ?? "/buscar-grupo");
    } catch (e) {
      if (e instanceof ApiError && e.code === "terms-outdated") {
        // They changed while this was open: the new ones have to be accepted.
        setAccepted(false);
        access.terms().then(setTerms, () => {});
      }
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Screen
      gap={22}
      onSubmit={submit}
      header={
        <>
          <SquareLink href="/" label={t("common.back")} />
          <StepBar step={3} total={3} label={t("common.stepOf", { step: 3, total: 3 })} />
        </>
      }
      actions={
        <>
          {(error || failed !== undefined) && <Notice>{t(error ?? errorMessage(failed))}</Notice>}
          {signup && !(adult && accepted) ? (
            <Button kind="disabled">{t("signUp.checkBoth")}</Button>
          ) : (
            <Button type="submit" arrow aria-busy={busy} disabled={!state}>
              {busy ? t("common.busy") : t("details.submit")}
            </Button>
          )}
        </>
      }
    >
      <div className={s.titleBlock}>
        <Headline>{t("details.title")}</Headline>
        <Subtitle>{t("details.subtitle")}</Subtitle>
      </div>
      <div className={s.fields}>
        <Field label={t("field.name")} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)}
          error={errors.name && t(errors.name)} maxLength={80} />
        <Field label={t("field.surnames")} autoComplete="family-name" value={surnames} onChange={(e) => setSurnames(e.target.value)}
          error={errors.surnames && t(errors.surnames)} maxLength={120} />
        <Field label={t("field.phone")} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
          error={errors.phone && t(errors.phone)} maxLength={20} />
      </div>
      <div>
        <span id="language-label" className={s.label}>{t("details.language")}</span>
        <OptionGroup labelledBy="language-label" options={OPTIONS} value={language} onChange={chooseLanguage} />
      </div>
      {signup && (
        <>
          <div className={s.checks}>
            <Checkbox label={t("signUp.adult")} checked={adult} onChange={setAdult} />
            <Checkbox label={t("signUp.terms")} checked={accepted} onChange={setAccepted} />
          </div>
          <LegalLinks terms={terms} />
        </>
      )}
    </Screen>
  );
}
