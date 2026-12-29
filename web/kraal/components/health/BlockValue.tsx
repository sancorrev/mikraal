"use client";

import type { ReadBlock } from "@/lib/health/describe";
import { useTexts } from "../Texts";
import { Unanswered } from "../Unanswered";

/** What a block says: the family's words as they wrote them, «No», or that nobody has answered. */
export function BlockValue({ block: { answer, entries } }: { block: Pick<ReadBlock, "answer" | "entries"> }) {
  const t = useTexts();
  if (answer === "unanswered") return <Unanswered text={t("health.unanswered")} />;
  if (entries.length === 0) return <span className="text-strong">{t(answer === "yes" ? "health.yes" : "health.no")}</span>;
  return (
    <ul className="flex flex-col gap-3">
      {entries.map(({ title, facts }, at) => (
        <li key={at} className="flex flex-col whitespace-pre-line">
          <span className={facts.length > 0 ? "text-strong" : undefined}>{title}</span>
          {facts.map(({ label, value }) => (
            <span key={label} className="text-small">
              <span className="text-ink-soft">{label.endsWith("?") ? label : `${label}:`} </span>
              {value}
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}
