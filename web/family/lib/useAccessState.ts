"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FAKE_DATA } from "./config";
import { herePath, signInAddress } from "./session-over";
import { access, type AccessStage, type AccessState } from "./access";

const PLACE: Record<AccessStage, string> = {
  anonymous: FAKE_DATA ? "/crear-cuenta" : "/entrar",
  verifying: "/crear-cuenta/codigo",
  signup: "/crear-cuenta/tus-datos",
  details: "/crear-cuenta/tus-datos",
  "signed-in": "/inicio",
};

/** Where each step of signing up lives. */
export function placeOf(stage: AccessStage) {
  return PLACE[stage];
}

/**
 * The server's step for this screen. If the person is at another step, it takes them there, so a reload
 * or reopening the app resumes where they were.
 */
export function useAccessState(allowed: AccessStage[]) {
  const router = useRouter();
  const [state, setState] = useState<AccessState>();
  const [failed, setFailed] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  const key = allowed.join();
  useEffect(() => {
    // Offline at first: asks again as soon as the connection is back.
    const again = () => setAttempt((a) => a + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);
  useEffect(() => {
    let live = true;
    setFailed(undefined);
    access.state().then(
      (s) => {
        if (!live) return;
        if (allowed.includes(s.stage)) setState(s);
        // Real data: signs in and comes back to this page. If there was a session, it says it is over.
        else if (s.stage === "anonymous" && !FAKE_DATA) router.replace(signInAddress(s.ended ? "sesion" : undefined, herePath()));
        else router.replace(placeOf(s.stage));
      },
      (e) => live && setFailed(e),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, router, attempt]);
  return { state, setState, failed, retry: () => setAttempt((a) => a + 1) };
}
