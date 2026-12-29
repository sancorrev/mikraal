"use client";

import { useSearchParams } from "next/navigation";
import type { MessageKey } from "@mikraal/common/i18n";
import { RENEWAL } from "@/lib/renewal/places";
import { useRenewalMemory } from "./RenewalMemory";
import { reviewPlace, useReviewAnswer } from "./ReviewProvider";

/** What was sent, and for whom. */
export interface Sent {
  memberId: string;
  requestId: string;
}

/** Whoever opened a screen that changes something (18, 28 and 30): where to go back, and what it has to know. */
export interface Opener {
  href: string;
  /** What the button that goes back says. */
  back: MessageKey;
  sent: (block: "data" | "health" | "documents", sent: readonly Sent[]) => void;
}

/** The address only carries which review, or that it was the renewal. */
export function useOpener(): Opener | undefined {
  const query = useSearchParams();
  const answer = useReviewAnswer();
  const { changeSent, documentSent } = useRenewalMemory();
  const periodId = query.get("revision");
  if (periodId) return { href: reviewPlace(periodId), back: "review.back", sent: (block, sent) => answer(periodId, sent.map((x) => x.memberId), block, "changed") };
  const step = query.get("renovacion");
  if (step === "datos" || step === "salud") return { href: `${RENEWAL}/${step}`, back: "renewal.back", sent: (block, sent) => block !== "documents" && changeSent(sent.map((x) => ({ ...x, step: block }))) };
  if (step === "documentos") return { href: `${RENEWAL}/${step}`, back: "renewal.back", sent: (_, sent) => documentSent(sent.map((x) => x.memberId)) };
  return undefined;
}
