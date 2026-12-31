import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Translate } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { PLANS, PROOFS } from "@/lib/payments/routes";
import type { PaymentsSummary } from "@/lib/payments/types";
import { useTexts, useTextsLocale } from "../Texts";
import { Card } from "../ui/card";

/** Everything around it is pressed too, and its focus is seen there. */
const WHOLE =
  "text-left after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus";

const countOf = (t: Translate, count: number) => (count === 1 ? t("payments.one") : t("payments.count", { count }));

/** How the money goes, in one strip. What waits for the treasury comes first, and it is also the way to it. */
export function MoneyStrip({ summary, onRefunds }: { summary: PaymentsSummary; onRefunds: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { inReview, plansToConfirm, refundsDue, toPay, toPayCents, overdue, overdueCents } = summary;
  const waits = (count: number, asks: "payments.summary.toReview" | "payments.summary.toConfirm" | "payments.summary.toSettle") => ({
    value: String(count),
    note: t(count > 0 ? asks : "payments.summary.nothing"),
    asks: count > 0,
  });
  return (
    <Strip>
      <Figure label={t("payments.summary.proofs")} href={PROOFS} {...waits(inReview, "payments.summary.toReview")} />
      <Figure label={t("payments.summary.plans")} href={PLANS} {...waits(plansToConfirm, "payments.summary.toConfirm")} />
      <Figure label={t("payments.summary.refunds")} onSelect={refundsDue > 0 ? onRefunds : undefined} {...waits(refundsDue, "payments.summary.toSettle")} />
      <Figure label={t("payments.summary.toPay")} value={euros(toPayCents, locale)} note={countOf(t, toPay)} />
      <Figure label={t("payments.summary.overdue")} value={euros(overdueCents, locale)} note={countOf(t, overdue)} />
    </Strip>
  );
}

/** Some figures side by side, in one surface. */
export function Strip({ children }: { children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden p-0">
      {/* Each figure draws the line before it, and the first of each row falls out. */}
      <ul className="-ml-px grid grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">{children}</ul>
    </Card>
  );
}

interface FigureProps {
  label: string;
  value: string;
  note: string;
  asks?: boolean;
  href?: string;
  /** When what it counts is in this same page. */
  onSelect?: () => void;
}

export function Figure({ label, value, note, asks, href, onSelect }: FigureProps) {
  return (
    <li className="relative -mt-px flex flex-col border-t border-l border-line px-4 py-3">
      <span className="flex items-center justify-between gap-2 text-label text-ink-soft">
        {href ? (
          <Link href={href} className={WHOLE}>
            {label}
          </Link>
        ) : onSelect ? (
          <button type="button" onClick={onSelect} className={WHOLE}>
            {label}
          </button>
        ) : (
          label
        )}
        {(href ?? onSelect) && <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm shrink-0" />}
      </span>
      <span className="text-heading tabular-nums">{value}</span>
      <span className={cn("text-small", asks ? "text-attention-ink" : "text-ink-soft")}>{note}</span>
    </li>
  );
}
