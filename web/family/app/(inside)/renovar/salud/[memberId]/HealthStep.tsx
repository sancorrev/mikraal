"use client";

import { useEffect } from "react";
import { HealthAnswer } from "@/components/inside/health/HealthAnswer";
import { useOnline } from "@/components/Screen";
import { placeOf } from "@/lib/renewal/load";
import { fromRenewal, STEP_PLACE } from "@/lib/renewal/places";
import { continuing } from "@/lib/renewal/steps";
import { useStepNav } from "@/lib/step-nav";
import { useRenewal } from "../../RenewalProvider";
import { useSaving } from "../../useSaving";

/** 32 · The record itself, with the screen of 31. Saying that it is the same is saved at once. */
export function HealthStep({ place }: { place: string }) {
  const nav = useStepNav();
  const online = useOnline();
  const { renewal } = useRenewal();
  const saving = useSaving();
  const back = STEP_PLACE.health;
  const member = continuing(renewal.members).find((m) => placeOf(m) === place && m.canAnswerHealth);
  const { land } = nav;
  // Opened with its address, and there is nothing to answer here: the record is not even asked for.
  useEffect(() => {
    if (!member) land(back);
  }, [member, land, back]);
  if (!member) return null;
  return (
    <HealthAnswer
      place={place}
      back={back}
      busy={saving.sending}
      offline={!online}
      problem={saving.problem}
      changeAt={(whose) => fromRenewal(`/familia/${whose.place}/salud/rellenar`, "salud")}
      // Leaving it empty is also leaving it as it is.
      onAnswer={() => void saving.send([{ member, answer: { step: "health", answer: "unchanged" } }], () => land(back))}
    />
  );
}
