"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { access } from "@/lib/access";
import { placeOf } from "@/lib/useAccessState";

/**
 * The app opens on the welcome. If the person was halfway through signing up, or is signed in, it takes
 * them to where they were (package 02: closing the app during verification resumes the same step).
 */
export function Resume() {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    access.state().then(
      (state) => live && state.stage !== "anonymous" && router.replace(placeOf(state.stage)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [router]);
  return null;
}
