"use client";

import { HealthAnswer } from "@/components/inside/health/HealthAnswer";
import { fromReview, reviewPlace, useReview } from "@/components/inside/ReviewProvider";
import { useStepNav } from "@/lib/step-nav";

/** 31 · Health is answered one by one, opening each record. What is answered is sent with the rest, at the end. */
export function HealthReview({ periodId, place }: { periodId: string; place: string }) {
  const nav = useStepNav();
  const { answer } = useReview(periodId);
  const back = reviewPlace(periodId);
  return (
    <HealthAnswer
      place={place}
      back={back}
      changeAt={(whose) => fromReview(`/familia/${whose.place}/salud/rellenar`, periodId)}
      onAnswer={(whose, given) => {
        answer([whose.id], "health", given);
        nav.back(back);
      }}
    />
  );
}
