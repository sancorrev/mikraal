"use client";

import { useEffect, useState } from "react";
import { localDraft } from "@/lib/enrollment/local-draft";
import type { FamilyHome } from "@/lib/home/types";

/**
 * This account's application half done that only this device has. One the server already lists is not: it can even be
 * sent, if the answer to sending it got lost on the way.
 */
export function useLocalDraft(accountId: string, home: FamilyHome) {
  const [draft, setDraft] = useState<{ id: string; step: string }>();
  useEffect(() => {
    let live = true;
    localDraft.read(accountId).then(
      (d) => live && setDraft(d && { id: d.draft.id, step: d.step }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [accountId]);
  const known = [...home.pending.items, ...home.inGroupHands].some((i) => i.reference?.id === draft?.id);
  return known ? undefined : draft;
}
