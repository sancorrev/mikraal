"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { access, type AccessState } from "@/lib/access";
import { placeOf } from "@/lib/useAccessState";

/**
 * The app opens on the welcome. If the person was halfway through signing up, or is signed in, it takes
 * them to where they were (package 02: closing the app during verification resumes the same step).
 */
export function Resume() {
  const router = useRouter();
  // Asked once: the page the person was going to is only told the first time.
  const asked = useRef<Promise<AccessState>>(undefined);
  useEffect(() => {
    let live = true;
    asked.current ??= access.state();
    asked.current.then(
      (state) => live && state.stage !== "anonymous" && router.replace(state.returnTo ?? placeOf(state.stage)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [router]);
  return null;
}
