"use client";

import { useState } from "react";
import { personName, when } from "@/lib/communication/describe";
import type { Confirmation } from "@/lib/communication/types";
import { people } from "@/lib/counts";
import { useFrame } from "../frame/FrameContext";
import { useToday } from "../frame/use-today";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

const FIRST = 6;

/** Who has said that they have read it, the last ones first. */
export function Confirmations({ all }: { all: readonly Confirmation[] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const { timeZone } = useFrame().workspace.group;
  const [isWhole, setIsWhole] = useState(false);
  const latest = [...all].sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));
  const shown = isWhole ? latest : latest.slice(0, FIRST);
  return (
    <Section level={2} title={t("confirmations.title")} note={all.length > 0 ? people(t, all.length) : undefined}>
      {all.length === 0 && <p className="text-ink-soft">{t("confirmations.none")}</p>}
      {all.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {shown.map(({ person, confirmedAt, changedSince }, at) => (
            <li key={`${confirmedAt}-${at}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0">
              <span className="text-strong wrap-anywhere">{personName(person) ?? t("confirmations.noName")}</span>
              <span className="text-small text-ink-soft">
                {[when(t, confirmedAt, { today, timeZone }, locale), changedSince && t("confirmations.before")].filter(Boolean).join(". ")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {latest.length > FIRST && (
        <Button size="sm" className="self-start" aria-expanded={isWhole} onClick={() => setIsWhole(!isWhole)}>
          {isWhole ? t("confirmations.fewer") : t("confirmations.every", { count: all.length })}
        </Button>
      )}
    </Section>
  );
}
