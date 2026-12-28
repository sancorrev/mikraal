"use client";

import { useAccessState } from "@/lib/useAccessState";

/** On a page for people who are signed in: whoever is not goes to sign in, and comes back here. */
export function NeedsSession() {
  useAccessState(["signed-in"]);
  return null;
}
