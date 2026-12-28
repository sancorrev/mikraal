"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, PasswordField } from "@/components/controls";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink, FeatherTrio, Headline, Notice, SquareLink } from "@/components/ui";
import { ownPages } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import type { MessageKey } from "@mikraal/common/i18n";
import s from "../account.module.css";

/** 02 · Iniciar sesión. One message for any wrong pair: it never says which of the two failed. */
export function SignIn() {
  const t = useT();
  const router = useRouter();
  const errorId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [missing, setMissing] = useState<{ email?: boolean; password?: boolean }>({});
  const [error, setError] = useState<MessageKey>();

  const submit = async () => {
    if (busy) return;
    const empty = { email: !email.trim(), password: !password };
    setMissing(empty);
    setWrong(false);
    setError(undefined);
    if (empty.email || empty.password) return;
    setBusy(true);
    try {
      const state = await ownPages.signIn(email.trim(), password);
      setPassword("");
      router.replace(state.stage === "details" ? "/crear-cuenta/tus-datos" : "/inicio");
    } catch (e) {
      if (e instanceof ApiError && e.code === "invalid-credentials") setWrong(true);
      else setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Screen
      onSubmit={submit}
      hero={
        <>
          <FeatherTrio className={s.trio} />
          <SquareLink href="/" label={t("common.back")} onLight />
          <Headline className={s.heroTitle}>{t("signIn.title")}</Headline>
        </>
      }
      actions={
        <>
          {error && <Notice>{t(error)}</Notice>}
          <Button type="submit" arrow aria-busy={busy}>{busy ? t("common.busy") : t("signIn.submit")}</Button>
          <ButtonLink href="/crear-cuenta" kind="quiet">{t("signIn.createAccount")}</ButtonLink>
        </>
      }
    >
      <Field
        label={t("field.email")}
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={missing.email ? t("errors.required") : undefined}
        invalid={wrong}
        aria-describedby={wrong ? errorId : undefined}
      />
      <PasswordField
        label={t("field.password")}
        showLabel={t("field.showPassword")}
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={missing.password ? t("errors.required") : undefined}
        invalid={wrong}
        aria-describedby={wrong ? errorId : undefined}
      />
      {wrong && <Notice id={errorId}>{t("signIn.invalid")}</Notice>}
      <Link href="/recuperar" className={s.inlineLink}>{t("signIn.forgot")}</Link>
    </Screen>
  );
}
