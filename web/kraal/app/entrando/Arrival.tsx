"use client";

import { useEffect, useRef, useState } from "react";
import { Door } from "@/components/access/Door";
import { SignInButton } from "@/components/access/SignInButton";
import { LoadingState } from "@/components/states/LoadingState";
import { ProblemState } from "@/components/states/ProblemState";
import { useTexts } from "@/components/Texts";
import { access, type SessionState } from "@/lib/access";
import { ApiError, asApiError } from "@/lib/api/errors";
import { errorKey } from "@/lib/i18n";

interface ArrivalProps {
  /** Why the provider or the server did not open the session. */
  problem?: "sign-in-failed" | "unavailable";
}

/** Back from the provider: the server says whether there is a session, and the page the person was going to. */
export function Arrival({ problem = "sign-in-failed" }: ArrivalProps) {
  const t = useTexts();
  const [outcome, setOutcome] = useState<"closed" | ApiError>();
  const [attempt, setAttempt] = useState(0);
  // Asked once per attempt: the page to go to is only told the first time.
  const asked = useRef<{ attempt: number; state: Promise<SessionState> }>(undefined);

  useEffect(() => {
    let isLive = true;
    setOutcome(undefined);
    if (asked.current?.attempt !== attempt) asked.current = { attempt, state: access.state() };
    asked.current.state.then(
      (state) => {
        if (!isLive) return;
        // Not a page change inside the web: whatever was open before signing in starts again.
        if (state.isOpen) location.replace(state.returnTo ?? "/");
        else setOutcome("closed");
      },
      (error: unknown) => isLive && setOutcome(asApiError(error)),
    );
    return () => {
      isLive = false;
    };
  }, [attempt]);

  if (outcome === "closed") {
    return (
      <Door title={t("access.failed.title")} text={t(errorKey(new ApiError(problem)))}>
        <SignInButton size="door" />
      </Door>
    );
  }
  return (
    <main className="mx-auto max-w-reading-max p-4 desktop:py-16">
      {outcome ? <ProblemState problem={outcome} onRetry={() => setAttempt((n) => n + 1)} /> : <LoadingState rows={1} />}
    </main>
  );
}
