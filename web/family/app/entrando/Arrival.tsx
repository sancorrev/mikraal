"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import { access, type AccessState } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import { signInAddress } from "@/lib/session-over";
import { placeOf } from "@/lib/useAccessState";

/** Back from the provider: the server says the step, and the page the person was going to. */
export function Arrival() {
  const t = useT();
  const router = useRouter();
  const problem = useSearchParams().get("error");
  const [failed, setFailed] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  // Asked once per attempt: the page to go to is only told the first time.
  const asked = useRef<{ attempt: number; state: Promise<AccessState> }>(undefined);

  useEffect(() => {
    let live = true;
    setFailed(undefined);
    if (asked.current?.attempt !== attempt) asked.current = { attempt, state: access.state() };
    asked.current.state.then(
      (state) => {
        if (!live) return;
        if (state.stage !== "anonymous") router.replace(state.returnTo ?? placeOf(state.stage));
        else router.replace(signInAddress(problem === "unavailable" ? "no-disponible" : "fallo"));
      },
      (e) => live && setFailed(e),
    );
    return () => {
      live = false;
    };
  }, [router, problem, attempt]);

  return (
    <Screen
      actions={
        failed === undefined ? (
          <Button kind="disabled">{t("common.busy")}</Button>
        ) : (
          <>
            <Notice>{t(errorMessage(failed))}</Notice>
            <Button kind="quiet" onClick={() => setAttempt((a) => a + 1)}>{t("common.retry")}</Button>
          </>
        )
      }
    >
      <div aria-busy={failed === undefined} />
    </Screen>
  );
}
