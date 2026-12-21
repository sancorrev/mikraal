"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { LOCALES, type Locale, type MessageKey } from "@mikraal/common/i18n";
import { Field, OptionGroup } from "@/components/controls";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Headline, Notice, SquareLink, StepBar, Subtitle } from "@/components/ui";
import { access } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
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

/** 05 · Tus datos. The language applies as soon as it is chosen. */
export function Details() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { state, failed } = useAccessState(["details", "signed-in"]);
  const [name, setName] = useState("");
  const [surnames, setSurnames] = useState("");
  const [phone, setPhone] = useState("");
  // Chosen here at once; the rest of the app follows when the server has rendered it again.
  const [language, setLanguage] = useState<Locale>(locale);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<MessageKey>();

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
    if (busy) return;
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
      await access.saveDetails({ name: name.trim(), surnames: surnames.trim(), phone: cleanPhone || undefined, language });
      router.push("/buscar-grupo");
    } catch (e) {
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
          <Button type="submit" arrow aria-busy={busy} disabled={!state}>
            {busy ? t("common.busy") : t("details.submit")}
          </Button>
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
    </Screen>
  );
}
