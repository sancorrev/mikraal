import type { Translate } from "@/lib/i18n";
import { collected, percentOf, readableIban } from "@/lib/payments/describe";
import { ACCOUNT, FEES, NEW_FEE } from "@/lib/payments/routes";
import type { Fee, SiblingDiscount, TreasurySettings } from "@/lib/payments/types";
import type { Resource } from "@/lib/resource";
import { Facts } from "../Facts";
import { Meter } from "../Meter";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { PanelLinks } from "./PanelLinks";

/** What is set up once goes apart, so that every day starts with what waits. */

export function FeesPanel({ fees, onRetry }: { fees: Resource<Fee[]>; onRetry: () => void }) {
  const t = useTexts();
  return (
    <Section level={2} title={t("fees.title")}>
      <ResourceView resource={fees} onRetry={onRetry}>
        {(all) => <ActiveFees fees={all.filter(({ status }) => status === "active")} />}
      </ResourceView>
      <PanelLinks links={[{ label: t("fees.all"), href: FEES }, { label: t("fees.new"), href: NEW_FEE }]} />
    </Section>
  );
}

function ActiveFees({ fees }: { fees: readonly Fee[] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  if (fees.length === 0) return <p className="text-ink-soft">{t("fees.none")}</p>;
  return (
    <ul className="flex flex-col gap-4 compact:gap-3">
      {fees.map((fee) => (
        <li key={fee.id} className="flex flex-col gap-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0 wrap-anywhere">{fee.title}</span>
            <span className="text-small text-ink-soft tabular-nums">{t("fees.percent", { percent: percentOf(fee) })}</span>
          </span>
          <Meter value={fee.paidCents} max={fee.askedCents} tone="settled" />
          <span className="text-small text-ink-soft tabular-nums">{t("fees.collected.line", { amounts: collected(t, fee, locale) })}</span>
        </li>
      ))}
    </ul>
  );
}

/** «10 % con dos, 20 % con tres o más». In the middle of a sentence. */
export const discountOf = (t: Translate, { twoPercent, threeOrMorePercent }: SiblingDiscount) =>
  threeOrMorePercent === 0 ? t("treasury.discount.none") : t("treasury.discount.value", { two: twoPercent, three: threeOrMorePercent });

export function AccountPanel({ settings: { account, siblingDiscount } }: { settings: TreasurySettings }) {
  const t = useTexts();
  return (
    <Section level={2} title={t("treasury.account")}>
      <Facts
        size="lines"
        facts={[
          ...(account
            ? [
                { label: t("treasury.holder"), value: account.holder },
                { label: t("treasury.iban"), value: <span className="tabular-nums">{readableIban(account.iban)}</span> },
              ]
            : []),
          { label: t("treasury.siblings"), value: discountOf(t, siblingDiscount) },
        ]}
      />
      <PanelLinks links={[{ label: t("treasury.title"), href: ACCOUNT }]} />
    </Section>
  );
}
