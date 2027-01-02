"use client";

import { useRef, useState } from "react";
import { shortDay } from "@/lib/activities/days";
import { decide } from "@/lib/requests/overtaken";
import { rounds } from "@/lib/rounds";
import type { Round } from "@/lib/rounds/types";
import { useToday } from "../frame/use-today";
import { DecisionForm } from "../review/DecisionForm";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";

const OVER: ReadonlySet<string> = new Set(["renewal-not-open"]);

interface ExtendDeadlineProps {
  round: Round;
  deadline: string;
  onDone: (text: string) => void;
  onOvertaken: () => void;
}

/** Only to a later day, and not beyond the round. */
export function ExtendDeadline({ round, deadline, onDone, onOvertaken }: ExtendDeadlineProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const field = useRef<HTMLDivElement>(null);
  const [day, setDay] = useState("");
  const [missing, setMissing] = useState<string>();
  const say = (one: string) => shortDay(one, locale);

  function extend() {
    const gap = !day || day <= deadline || day < today ? t("renewal.extend.later", { date: say(deadline > today ? deadline : today) }) : day > round.validTo ? t("renewal.extend.beyond", { date: say(round.validTo) }) : undefined;
    setMissing(gap);
    if (gap) return void field.current?.querySelector("input")?.focus();
    return decide(() => rounds.extend(round.id, day), async () => t("renewal.remind.over"), OVER);
  }

  return (
    <DecisionForm
      title={t("renewal.extend")}
      description={t(deadline < today ? "renewal.extend.text.over" : "renewal.extend.text", { date: say(deadline) })}
      confirmLabel={t("renewal.extend")}
      onConfirm={extend}
      onDone={() => onDone(t("renewal.extend.done", { date: say(day) }))}
      onOvertaken={onOvertaken}
    >
      <div ref={field}>
        <ShortField
          field="deadline"
          type="date"
          label={t("renewal.extend.day")}
          isRequired
          value={day}
          missing={missing}
          onChange={(value) => {
            setDay(value);
            setMissing(undefined);
          }}
        />
      </div>
    </DecisionForm>
  );
}
