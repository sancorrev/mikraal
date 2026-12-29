"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Answers } from "@/lib/update-periods/review";
import type { Block, HealthBlockAnswer } from "@/lib/update-periods/types";

interface Reviews {
  /** By period. */
  reviews: Record<string, Answers>;
  answer: (periodId: string, memberIds: readonly string[], block: Block, value: HealthBlockAnswer | undefined) => void;
}
/** How a review is told what was sent from another screen. */
export const useReviewAnswer = () => useContext(ReviewContext).answer;
const ReviewContext = createContext<Reviews>({ reviews: {}, answer: () => undefined });

/**
 * What has been answered in a review and not sent (31). It outlives each screen, because changing something is done in
 * another one, but only in memory: another group or signing out takes it away.
 */
export function ReviewProvider({ children }: { children: ReactNode }) {
  const [reviews, setReviews] = useState<Reviews["reviews"]>({});
  const answer = useCallback<Reviews["answer"]>((periodId, memberIds, block, value) => {
    setReviews((all) => {
      const answers = { ...all[periodId] };
      for (const id of memberIds) answers[id] = { ...answers[id], [block]: value };
      return { ...all, [periodId]: answers };
    });
  }, []);
  const value = useMemo(() => ({ reviews, answer }), [reviews, answer]);
  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>;
}

const NOTHING: Answers = {};
export function useReview(periodId: string) {
  const { reviews, answer } = useContext(ReviewContext);
  return {
    answers: reviews[periodId] ?? NOTHING,
    answer: (memberIds: readonly string[], block: Block, value: HealthBlockAnswer | undefined) => answer(periodId, memberIds, block, value),
  };
}

export const reviewPlace = (periodId: string) => `/revisar/${encodeURIComponent(periodId)}`;
/** The address of a screen that changes something, opened from a review: it only carries which one. */
export const fromReview = (href: string, periodId: string) => `${href}?revision=${encodeURIComponent(periodId)}`;
