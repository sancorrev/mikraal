"use client";

import { useEffect } from "react";
import { NotAllowed } from "@/components/inside/NotAllowed";
import { useLocale, useT } from "@/components/Locale";
import { weekdayDate } from "@/lib/dates";
import { namesOf } from "@/lib/renewal/describe";
import { STEP_PLACE } from "@/lib/renewal/places";
import { answerable, isFinished, isUntouched, whereNow } from "@/lib/renewal/steps";
import { useStepNav } from "@/lib/step-nav";
import { Finished } from "./Finished";
import { Progress } from "./Progress";
import { useRenewal } from "./RenewalProvider";
import { Waiting } from "./Waiting";

/** 32 · Where the renewal is: not started, halfway, waiting for somebody else, finished or out of time. */
export function Entry() {
  const t = useT();
  const locale = useLocale();
  const { renewal, able } = useRenewal();
  const { members } = renewal;
  const mine = members.filter((m) => m.canAct);
  const finished = mine.length > 0 && mine.every(isFinished);
  const starts = renewal.open && !finished && mine.length > 0 && isUntouched(answerable(members));
  const { land } = useStepNav();
  // Nothing said yet: straight to the first question, that takes the place of this page.
  useEffect(() => {
    if (starts) land(STEP_PLACE.decision);
  }, [starts, land]);

  if (starts) return null;
  if (finished) return <Finished />;
  if (!renewal.open) return <NotAllowed title={t("renewal.closed", { date: weekdayDate(locale, renewal.deadline) })} help={t("renewal.closed.help")} back="/inicio" />;
  if (mine.length === 0) return <NotAllowed title={t("renewal.notMine")} help={t("renewal.notMine.help", { list: namesOf(locale, members) })} back="/inicio" />;
  const now = whereNow(members, able);
  if (now.at === "waiting") return <Waiting left={now.left} />;
  return now.at === "finished" ? <Finished /> : <Progress at={now.at} />;
}
