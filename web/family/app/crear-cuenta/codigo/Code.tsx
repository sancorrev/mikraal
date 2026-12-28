"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Feather, Headline, Notice, SquareLink, StepBar } from "@/components/ui";
import { ownPages } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { placeOf, useAccessState } from "@/lib/useAccessState";
import s from "../../account.module.css";

const LENGTH = 6;

function useSecondsUntil(iso: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [iso]);
  return iso ? Math.max(0, Math.ceil((Date.parse(iso) - now) / 1000)) : 0;
}

/** 04 · Código del correo. Six digits, number keyboard, autofill and paste. Another code after 45 s. */
export function Code() {
  const t = useT();
  const router = useRouter();
  const { state, setState, failed } = useAccessState(["verifying"]);
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [info, setInfo] = useState<MessageKey>();
  const seconds = useSecondsUntil(state?.resendAvailableAt);

  const verify = async (value: string) => {
    if (busy || value.length !== LENGTH) return;
    setBusy(true);
    setError(undefined);
    setInfo(undefined);
    try {
      const next = await ownPages.verifyEmail(value);
      router.replace(placeOf(next.stage));
    } catch (e) {
      if (e instanceof ApiError && e.code === "invalid-code") setWrong(true);
      else setError(errorMessage(e));
      setBusy(false);
    }
  };

  const change = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, LENGTH);
    setCode(digits);
    setWrong(false);
    if (digits.length === LENGTH) void verify(digits);
  };

  const paste = async () => {
    setError(undefined);
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/\D/g, "");
      if (digits.length < LENGTH) throw new Error("no code");
      change(digits.slice(0, LENGTH));
    } catch {
      setInfo("code.pasteFailed");
      input.current?.focus();
    }
  };

  const resend = async () => {
    setError(undefined);
    setInfo(undefined);
    try {
      setState(await ownPages.resendCode());
      setInfo("code.resent");
      setCode("");
      setWrong(false);
      input.current?.focus();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  useEffect(() => {
    // The keyboard opens on its own: the code is the only thing to do here.
    if (state) input.current?.focus();
  }, [state]);

  const active = focused && !busy ? Math.min(code.length, LENGTH - 1) : -1;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <Screen
      gap={32}
      decoration={<Feather color="var(--color-lila)" className={s.feather04} />}
      header={
        <>
          <SquareLink href="/crear-cuenta" label={t("common.back")} />
          <StepBar step={2} total={3} label={t("common.stepOf", { step: 2, total: 3 })} />
        </>
      }
      actions={
        <>
          {(error || (failed !== undefined && errorMessage(failed))) && <Notice>{t(error ?? errorMessage(failed))}</Notice>}
          <Button center onClick={paste} aria-busy={busy}>
            {busy ? t("common.busy") : t("code.paste")}
          </Button>
        </>
      }
    >
      <div className={s.titleBlock} style={{ gap: 12 }}>
        <Headline className={s.codeTitle}>{t("code.title")}</Headline>
        <p className={s.legal} style={{ fontSize: "1.0625rem" }}>
          {t("code.subtitle")} <span className={s.email}>{state?.email}</span>
        </p>
      </div>
      <div>
        <div className={[s.code, wrong ? s.codeBad : ""].join(" ")}>
          {Array.from({ length: LENGTH }, (_, i) => (
            <span key={i} aria-hidden="true" className={[s.box, i === active ? s.boxActive : ""].join(" ")}>
              {i === active && !code[i] ? <span className={s.caret} /> : code[i]}
            </span>
          ))}
          <input
            ref={input}
            className={s.codeInput}
            aria-label={t("code.label")}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? "code-error" : undefined}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={LENGTH}
            value={code}
            disabled={!state}
            onChange={(e) => change(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
        </div>
        {wrong && <Notice id="code-error">{t("code.invalid")}</Notice>}
        {info && <Notice>{t(info)}</Notice>}
      </div>
      <div className={s.codeRow}>
        {seconds > 0 ? (
          <span className={s.countdown}>{t("code.resendIn", { time })}</span>
        ) : (
          <button type="button" className={s.resend} onClick={resend} disabled={!state}>{t("code.resend")}</button>
        )}
        <Link href="/crear-cuenta">{t("code.changeEmail")}</Link>
      </div>
    </Screen>
  );
}
