"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Checkbox, Field, PasswordField } from "@/components/controls";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Headline, Notice, SquareLink, StepBar, Subtitle } from "@/components/ui";
import { access, type CurrentTerms } from "@/lib/access";
import { errorMessage, isEmail } from "@/lib/errors";
import s from "../account.module.css";

const MIN_PASSWORD = 12;

/** 03 · Crear cuenta. The button only works with both boxes ticked; both start empty. */
export function SignUp() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [terms, setTerms] = useState<CurrentTerms>();
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: MessageKey; password?: MessageKey }>({});
  const [error, setError] = useState<MessageKey>();

  useEffect(() => {
    // Coming back from 04 with «Cambiar correo»: the address being verified is written in already.
    access.state().then((state) => state.stage === "verifying" && state.email && setEmail((e) => e || state.email!), () => {});
    access.terms().then(setTerms, () => {});
  }, []);

  const submit = async () => {
    if (busy || !adult || !accepted) return;
    const errors = {
      email: !email.trim() ? ("errors.required" as const) : !isEmail(email) ? ("errors.email" as const) : undefined,
      password: password.length < MIN_PASSWORD ? ("signUp.passwordShort" as const) : undefined,
    };
    setFieldErrors(errors);
    setError(undefined);
    if (errors.email || errors.password) return;
    setBusy(true);
    try {
      const current = terms ?? (await access.terms());
      setTerms(current);
      await access.signUp({ email: email.trim(), password, adult, termsVersion: current.version, language: locale });
      setPassword("");
      router.push("/crear-cuenta/codigo");
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const ready = adult && accepted;
  return (
    <Screen
      onSubmit={submit}
      header={
        <>
          <SquareLink href="/" label={t("common.back")} />
          <StepBar step={1} total={3} label={t("common.stepOf", { step: 1, total: 3 })} />
        </>
      }
      actions={
        <>
          {error && <Notice>{t(error)}</Notice>}
          {ready ? (
            <Button type="submit" arrow aria-busy={busy}>{busy ? t("common.busy") : t("signUp.submit")}</Button>
          ) : (
            <Button kind="disabled">{t("signUp.checkBoth")}</Button>
          )}
        </>
      }
    >
      <div className={s.titleBlock}>
        <Headline>{t("signUp.title")}</Headline>
        <Subtitle>{t("signUp.subtitle")}</Subtitle>
      </div>
      <div className={s.fields}>
        <Field
          label={t("field.email")}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email && t(fieldErrors.email)}
        />
        <PasswordField
          label={t("field.password")}
          showLabel={t("field.showPassword")}
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password && t(fieldErrors.password)}
          aria-describedby="password-help"
          minLength={MIN_PASSWORD}
        />
        <p id="password-help" className={s.legal} style={{ lineHeight: "1.3125rem" }}>{t("signUp.passwordHelp")}</p>
      </div>
      <div className={s.checks}>
        <Checkbox label={t("signUp.adult")} checked={adult} onChange={setAdult} />
        <Checkbox label={t("signUp.terms")} checked={accepted} onChange={setAccepted} />
      </div>
      <p className={s.legal}>
        {t("signUp.legalBefore")}
        <Link href={terms?.termsUrl ?? "/condiciones"}>{t("signUp.legalTerms")}</Link>
        {t("signUp.legalAnd")}
        <Link href={terms?.privacyUrl ?? "/privacidad"}>{t("signUp.legalPrivacy")}</Link>
        {t("signUp.legalAfter")}
      </p>
    </Screen>
  );
}
