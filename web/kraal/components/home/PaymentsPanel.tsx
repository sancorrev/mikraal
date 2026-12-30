"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { euros } from "@/lib/money";
import { payments } from "@/lib/payments";
import { PAYMENTS, PLANS, PROOFS } from "@/lib/payments/routes";
import type { PaymentsSummary } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { PanelLinks } from "../payments/PanelLinks";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";

/** What is still to come in and what waits for the treasury. */
export function PaymentsPanel() {
  const t = useTexts();
  const [summary, reload] = useResource(payments.summary);
  return (
    <Section level={2} title={t("home.payments")}>
      <ResourceView resource={summary} onRetry={reload}>
        {(data) => <Money summary={data} />}
      </ResourceView>
      <PanelLinks links={[{ label: t("home.payments.all"), href: PAYMENTS }]} />
    </Section>
  );
}

function Money({ summary: { toPay, toPayCents, inReview, overdue, plansToConfirm } }: { summary: PaymentsSummary }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const waiting = [
    { label: t("home.payments.proofs"), count: inReview, href: PROOFS },
    { label: t("home.payments.overdue"), count: overdue, href: PAYMENTS },
    { label: t("home.payments.plans"), count: plansToConfirm, href: PLANS },
  ].filter(({ count }) => count > 0);
  return (
    <>
      {toPay === 0 ? (
        <p className="text-ink-soft">{t("home.payments.settled")}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-title tabular-nums">{euros(toPayCents, locale)}</p>
          <p className="text-small text-ink-soft">{toPay === 1 ? t("home.payments.toPay.one") : t("home.payments.toPay.many", { count: toPay })}</p>
        </div>
      )}
      {waiting.length > 0 && (
        <ul className="flex flex-col divide-y divide-line border-t border-line">
          {waiting.map(({ label, count, href }) => (
            <li key={label} className="relative flex min-h-control items-center gap-3">
              <Link
                href={href}
                className="flex-1 after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus"
              >
                {label}
              </Link>
              <span className="text-strong tabular-nums">{count}</span>
              <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm text-ink-soft" />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
