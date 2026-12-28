"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { access, provider } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import type { SignInReason } from "@/lib/session-over";
import { placeOf } from "@/lib/useAccessState";
import { useT } from "./Locale";
import { Screen } from "./Screen";
import { Button, FeatherTrio, Headline, Notice, SquareLink } from "./ui";
import s from "@/app/account.module.css";

const REASONS: Record<SignInReason, MessageKey> = {
  sesion: "signIn.sessionOver",
  fallo: "signIn.failed",
  "no-disponible": "errors.unavailable",
};

/** Leaving for the provider's pages from a button. */
function useProvider(returnTo?: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  useEffect(() => {
    // Coming back with the browser's «back», the page is shown as it was left.
    const shown = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
  const start = async (intent: "sign-in" | "sign-up") => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await provider.start(intent, returnTo);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  return { start, busy, error };
}

/** The two buttons of 01 with real data. */
export function WelcomeButtons() {
  const t = useT();
  const { start, busy, error } = useProvider();
  return (
    <>
      {error && <Notice>{t(error)}</Notice>}
      <Button block aria-busy={busy} onClick={() => start("sign-up")}>{t("welcome.createAccount")}</Button>
      <Button kind="text" onClick={() => start("sign-in")}>{t("welcome.haveAccount")}</Button>
    </>
  );
}

/**
 * /entrar and /crear-cuenta with real data: why the person is here and the way to the provider's pages. It does not leave
 * by itself, so the browser's «back» does not send them there again. Not designed: made with the pieces of 02.
 */
export function ProviderEntry() {
  const t = useT();
  const router = useRouter();
  const query = useSearchParams();
  const { start, busy, error } = useProvider(query.get("volver") ?? undefined);
  const reason = REASONS[query.get("motivo") as SignInReason];

  useEffect(() => {
    let live = true;
    access.state().then((state) => live && state.stage !== "anonymous" && router.replace(state.returnTo ?? placeOf(state.stage)), () => {});
    return () => {
      live = false;
    };
  }, [router]);

  const message = error ?? reason;
  return (
    <Screen
      hero={
        <>
          <FeatherTrio className={s.trio} />
          <SquareLink href="/" label={t("common.back")} onLight />
          <Headline className={s.heroTitle}>{t("signIn.title")}</Headline>
        </>
      }
      actions={
        <>
          <Button arrow aria-busy={busy} onClick={() => start("sign-in")}>{busy ? t("common.busy") : t("signIn.submit")}</Button>
          <Button kind="quiet" onClick={() => start("sign-up")}>{t("signIn.createAccount")}</Button>
        </>
      }
    >
      {message ? <Notice>{t(message)}</Notice> : <p className={s.legal}>{t("signIn.needed")}</p>}
    </Screen>
  );
}
