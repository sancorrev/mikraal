import type { Locale, Translate } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { dueDay, isToPay, nameOf, partOf, stateOf, transferOf } from "@/lib/payments/describe";
import { paymentHref, proofHref } from "@/lib/payments/routes";
import type { Payment } from "@/lib/payments/types";
import type { Action } from "@/lib/use-action";
import { DataTable, type Column, type RowInBrief } from "../DataTable";
import { ProblemText } from "../ProblemText";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";

/** One transfer that pays several parts waits once for its answer, as what it is: all of them. */
const whatWaits = (t: Translate, payment: Payment) => transferOf(t, payment.status === "in-review" ? payment : { ...payment, together: undefined });

interface PaymentsTableProps {
  rows: readonly Payment[];
  hasMore: boolean;
  more: Action<[]>;
  empty: React.ReactNode;
}

/** Who has to pay what. One with a proof waiting opens where it is answered. */
export function PaymentsTable({ rows, hasMore, more, empty }: PaymentsTableProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const count = hasMore ? t("payments.first", { count: rows.length }) : rows.length === 1 ? t("payments.one") : t("payments.count", { count: rows.length });
  return (
    <>
      <p role="status" className="sr-only">{count}</p>
      <DataTable
        label={t("payments.list")}
        rows={rows}
        columns={columns(t, locale)}
        rowId={({ id }) => id}
        rowName={({ member }) => nameOf(member)}
        rowHref={({ id, status }) => (status === "in-review" ? proofHref(id) : paymentHref(id))}
        inBrief={(payment) => inBrief(t, locale, payment)}
        footer={count}
        empty={empty}
      />
      {hasMore && (
        <Button className="self-center" aria-disabled={more.isBusy} onClick={() => void more.run()}>
          {t(more.isBusy ? "common.busy" : "payments.more")}
        </Button>
      )}
      <ProblemText problem={more.problem} />
    </>
  );
}

/** On a phone, when it is due only matters while it is waited for. */
function inBrief(t: Translate, locale: Locale, payment: Payment): RowInBrief {
  const state = stateOf(t, payment);
  const { title, amountCents } = whatWaits(t, payment);
  const isWaited = isToPay(payment) && !payment.overdue;
  return {
    lead: <Avatar name={nameOf(payment.member)} />,
    aside: euros(amountCents, locale),
    details: [{ text: title }],
    statuses: [isWaited && payment.status === "pending" ? { ...state, label: t("payments.dueOn", { date: dueDay(payment.dueDate, locale) }) } : state],
  };
}

const columns = (t: Translate, locale: Locale): Column<Payment>[] => [
  {
    id: "member",
    header: t("payments.member"),
    width: 9.5,
    cell: ({ member }) => (
      <span className="flex items-center gap-3 compact:gap-2">
        <Avatar name={nameOf(member)} />
        <span className="text-strong">{nameOf(member)}</span>
      </span>
    ),
  },
  {
    id: "title",
    header: t("payments.title"),
    width: 9.5,
    cell: (payment) => {
      if (payment.status === "in-review" && payment.together) return whatWaits(t, payment).title;
      const part = partOf(t, payment);
      return (
        <>
          {payment.title}
          {part && <span className="text-ink-soft">, <span className="whitespace-nowrap">{part}</span></span>}
        </>
      );
    },
  },
  { id: "reference", header: t("payments.reference"), width: 8.25, cell: ({ reference }) => <span className="whitespace-nowrap text-small text-ink-soft tabular-nums">{reference}</span> },
  { id: "due", header: t("payments.due"), width: 4.25, cell: ({ dueDate }) => dueDay(dueDate, locale) },
  { id: "amount", header: t("payments.amount"), width: 4.25, cell: (payment) => <span className="text-strong tabular-nums">{euros(whatWaits(t, payment).amountCents, locale)}</span> },
  { id: "state", header: t("payments.state"), width: 9.5, cell: (payment) => <StatusChip {...stateOf(t, payment)} /> },
];
