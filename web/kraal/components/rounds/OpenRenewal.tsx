"use client";

import { families } from "@/lib/counts";
import { fullDate } from "@/lib/dates";
import { decide } from "@/lib/requests/overtaken";
import { rounds } from "@/lib/rounds";
import { overCapacity } from "@/lib/rounds/describe";
import type { Preview, Round } from "@/lib/rounds/types";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts, useTextsLocale } from "../Texts";

/** What the server answers when things are no longer as they were read here. */
const CHANGED: ReadonlySet<string> = new Set(["renewal-over-capacity", "round-changed", "round-not-planned"]);

/** It reaches every family and cannot be taken back: how many, and which sections go over their places, is said before. */
export function OpenRenewal({ round, preview, onDone }: { round: Round; preview: Preview; onDone: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const over = overCapacity(preview);
  const out = preview.members.filter(({ outcome }) => outcome !== "renews");
  const [only] = over;
  return (
    <DecisionForm
      title={t("rounds.open.title", { round: round.name })}
      description={t("rounds.open.text", { families: families(t, preview.families), date: round.renewalDeadline ? fullDate(round.renewalDeadline, timeZone, locale) : "" })}
      confirmLabel={!only ? t("rounds.open") : over.length === 1 ? t("rounds.open.over.one", { section: only.section.name }) : t("rounds.open.over.many", { count: over.length })}
      backLabel={t("rounds.open.back")}
      onConfirm={() => decide(() => rounds.openRenewal(round, over.length > 0), async () => t("rounds.open.overtaken"), CHANGED)}
      onDone={onDone}
      onOvertaken={onDone}
    >
      {only && (
        <Notice tone="attention">
          <ul>
            {over.map(({ section, expected, capacity }) => (
              <li key={section.id} className="text-strong">
                {t("rounds.open.over", { section: section.name, count: expected, capacity: capacity ?? 0 })}
              </li>
            ))}
          </ul>
          <p>{t("rounds.open.over.text")}</p>
        </Notice>
      )}
      {out.length > 0 && <p>{out.length === 1 ? t("rounds.open.out.one", { name: `${out[0]!.name} ${out[0]!.surnames}` }) : t("rounds.open.out.many", { count: out.length })}</p>}
    </DecisionForm>
  );
}
