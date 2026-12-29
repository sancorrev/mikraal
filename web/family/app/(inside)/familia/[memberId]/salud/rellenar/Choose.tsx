"use client";

import type { ReactNode } from "react";
import { CheckRow } from "@/components/controls";
import { Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/ui";
import { shortAnswer, titleOf, type Person } from "@/lib/health/describe";
import { questionsOf, type Question } from "@/lib/health/questions";
import type { HealthContent, HealthFormField } from "@/lib/health/types";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/** 28 B · What has changed. Nothing comes marked, and what is not marked is sent as it is. */
export function Choose(props: {
  header: ReactNode;
  content: HealthContent;
  fields: readonly HealthFormField[];
  person: Person;
  chosen: readonly Question[];
  onChange: (chosen: Question[]) => void;
  onNext: () => void;
}) {
  const t = useT();
  const { chosen, fields } = props;
  // As drawn, the group's own questions come last here.
  const isExtra = (q: Question) => q.startsWith("extra:");
  const all = questionsOf(fields);
  const rows = [...all.filter((q) => !isExtra(q)), ...all.filter(isExtra)];
  const count = chosen.length;
  return (
    <Screen
      gap={24}
      header={props.header}
      offlineMessage="health.offline"
      actions={
        count === 0 ? (
          <Button kind="disabled">{t("health.chooseWhat")}</Button>
        ) : (
          <Button arrow onClick={props.onNext}>{t(count === 1 ? "health.changeOne" : "health.changeMany", { count })}</Button>
        )
      }
    >
      <div className={s.heading}>
        <Title as="h1" size={44} focusable>{t("health.whatChanged")}</Title>
        <p className={u.help17}>{t("health.whatChanged.help")}</p>
      </div>
      <div className={u.rows} role="group" aria-label={t("health.whatChanged")}>
        {rows.map((q) => (
          <CheckRow
            key={q}
            title={titleOf(t, q, fields)}
            detail={shortAnswer(t, q, props.content, props.person)}
            checked={chosen.includes(q)}
            onChange={(on) => props.onChange(on ? [...chosen, q] : chosen.filter((x) => x !== q))}
          />
        ))}
      </div>
    </Screen>
  );
}
