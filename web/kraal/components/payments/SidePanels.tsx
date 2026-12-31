import type { Translate } from "@/lib/i18n";
import { euros, signedEuros } from "@/lib/money";
import { formState, toDeliver } from "@/lib/orders/describe";
import { NEW_ORDER_FORM, ORDERS } from "@/lib/orders/routes";
import type { OrderForm } from "@/lib/orders/types";
import { collected, percentOf, readableIban } from "@/lib/payments/describe";
import { ACCOUNT, CONTROL, FEES, LEDGER, NEW_FEE } from "@/lib/payments/routes";
import type { Fee, Ledger, PaymentBoard, SiblingDiscount, TreasurySettings } from "@/lib/payments/types";
import type { Resource } from "@/lib/resource";
import { Facts } from "../Facts";
import { Meter } from "../Meter";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { PanelLinks } from "./PanelLinks";

/** What is set up once goes apart, so that every day starts with what waits. */

/** How much of all that has been asked for is in, and the way to who has paid it. */
export function ControlPanel({ board, onRetry }: { board: Resource<PaymentBoard>; onRetry: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <Section level={2} title={t("control.title")} note={board.status === "ready" && board.data.people > 0 ? t("fees.percent", { percent: percentOf(board.data) }) : undefined}>
      <ResourceView resource={board} onRetry={onRetry}>
        {(data) => (
          <div className="flex flex-col gap-1">
            <span className="tabular-nums">{t("fees.collected.line", { amounts: collected(t, data, locale) })}</span>
            <Meter value={data.paidCents} max={data.askedCents} tone="settled" />
          </div>
        )}
      </ResourceView>
      <PanelLinks links={[{ label: t("control.panel.open"), href: CONTROL }]} />
    </Section>
  );
}

export function LedgerPanel({ book, onRetry }: { book: Resource<Ledger>; onRetry: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <Section level={2} title={t("ledger.title")}>
      <ResourceView resource={book} onRetry={onRetry}>
        {({ familiesCents, otherIncomeCents, expenseCents, refundedCents, resultCents }) => (
          <Facts
            size="lines"
            facts={[
              { label: t("ledger.in"), value: <span className="tabular-nums">{euros(familiesCents + otherIncomeCents, locale)}</span> },
              { label: t("ledger.expense"), value: <span className="tabular-nums">{euros(expenseCents + refundedCents, locale)}</span> },
              { label: t("ledger.result"), value: <span className="text-strong tabular-nums">{signedEuros(resultCents, locale)}</span> },
            ]}
          />
        )}
      </ResourceView>
      <PanelLinks links={[{ label: t("ledger.panel.open"), href: LEDGER }]} />
    </Section>
  );
}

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

/** What can be ordered now, and what is left to hand over. */
export function OrdersPanel({ forms, onRetry }: { forms: Resource<OrderForm[]>; onRetry: () => void }) {
  const t = useTexts();
  return (
    <Section level={2} title={t("orders.title")}>
      <ResourceView resource={forms} onRetry={onRetry}>
        {(all) => <CurrentForms forms={all.filter((form) => form.open || toDeliver(form) > 0)} />}
      </ResourceView>
      <PanelLinks links={[{ label: t("orders.panel.all"), href: ORDERS }, { label: t("orders.new"), href: NEW_ORDER_FORM }]} />
    </Section>
  );
}

function CurrentForms({ forms }: { forms: readonly OrderForm[] }) {
  const t = useTexts();
  if (forms.length === 0) return <p className="text-ink-soft">{t("orders.panel.none")}</p>;
  return (
    <ul className="flex flex-col gap-3 compact:gap-2">
      {forms.map((form) => (
        <li key={form.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="min-w-0 wrap-anywhere">{form.title}</span>
          <StatusChip {...formState(t, form)} />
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
