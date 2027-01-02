"use client";

import { members, people } from "@/lib/counts";
import { decide } from "@/lib/requests/overtaken";
import { rounds } from "@/lib/rounds";
import { isUnfinished, type Followed } from "@/lib/rounds/describe";
import type { ReminderResult } from "@/lib/rounds/types";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";

const OVER: ReadonlySet<string> = new Set(["renewal-not-open", "renewal-deadline-passed"]);

interface RemindRenewalProps {
  roundId: string;
  /** How many a reminder to everybody would reach now. */
  recipients: number;
  /** Missing for everybody who has not finished. */
  chosen?: readonly Followed[];
  onDone: (result: ReminderResult) => void;
  onOvertaken: () => void;
}

/** An email to whoever has not finished. Who does not go on has already answered. */
export function RemindRenewal({ roundId, recipients, chosen, onDone, onOvertaken }: RemindRenewalProps) {
  const t = useTexts();
  const unfinished = chosen?.filter(isUnfinished);
  const others = (chosen?.length ?? 0) - (unfinished?.length ?? 0);
  let result: ReminderResult | undefined;
  return (
    <DecisionForm
      title={t("renewal.remind.title")}
      description={unfinished ? t("renewal.remind.text.chosen", { members: members(t, unfinished.length) }) : t("renewal.remind.text", { people: people(t, recipients) })}
      confirmLabel={unfinished ? t("renewal.remind.send") : t("renewal.remind.button", { people: people(t, recipients) })}
      onConfirm={() => decide(async () => void (result = await rounds.remind(roundId, unfinished?.map(({ id }) => id))), async () => t("renewal.remind.over"), OVER)}
      onDone={() => result && onDone(result)}
      onOvertaken={onOvertaken}
    >
      {others > 0 && <p>{t(others === 1 ? "renewal.remind.others.one" : "renewal.remind.others.many", { count: others })}</p>}
      <p className="text-small text-ink-soft">{t("renewal.remind.onceADay")}</p>
    </DecisionForm>
  );
}
