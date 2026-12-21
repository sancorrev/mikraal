"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { access, type AccessStage, type AccessState } from "./access";

const PLACE: Record<AccessStage, string> = {
  anonymous: "/crear-cuenta",
  verifying: "/crear-cuenta/codigo",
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
  const key = allowed.join();
  useEffect(() => {
    let live = true;
    access.state().then(
      (s) => {
        if (!live) return;
        if (allowed.includes(s.stage)) setState(s);
        else router.replace(placeOf(s.stage));
      },
      (e) => live && setFailed(e),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, router]);
  return { state, setState, failed };
}
