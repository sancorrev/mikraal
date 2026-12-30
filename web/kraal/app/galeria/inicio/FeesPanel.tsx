import { money } from "@mikraal/common/formats";
import { Meter } from "@/components/Meter";
import { Section } from "@/components/Section";
import { StatusChip, type StatusKind } from "@/components/StatusChip";
import { useTextsLocale } from "@/components/Texts";
import { Button } from "@/components/ui/button";
import type { Fees } from "./board";
import { TEXTS } from "./texts";

/** What has come in and what has not, with what can be done about the second. */
export function FeesPanel({ fees: { collected, overdue, toReview, onTime } }: { fees: Fees }) {
  const locale = useTextsLocale();
  const total = collected + overdue.amount + toReview.amount + onTime.amount;
  const pending: { label: string; kind: StatusKind; amount: number; members: number }[] = [
    { label: TEXTS.overdue, kind: "action", ...overdue },
    { label: TEXTS.toReview, kind: "action", ...toReview },
    { label: TEXTS.onTime, kind: "neutral", ...onTime },
  ];
  return (
    <Section level={2} title={TEXTS.fees}>
      <div className="flex flex-col gap-2">
        <p className="tabular-nums">{TEXTS.collected(money(collected, locale), money(total, locale))}</p>
        <Meter value={collected} max={total} tone="settled" />
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {pending.map(({ label, kind, amount, members }) => (
          <li key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
            <span className="flex flex-col items-start">
              <StatusChip kind={kind} label={label} />
              <span className="text-small text-ink-soft">{TEXTS.ofMembers(members)}</span>
            </span>
            <span className="text-strong tabular-nums">{money(amount, locale)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {toReview.members > 0 && <Button size="sm">{TEXTS.reviewReceipts}</Button>}
        {overdue.members > 0 && <Button size="sm">{TEXTS.remindOverdue}</Button>}
      </div>
    </Section>
  );
}
