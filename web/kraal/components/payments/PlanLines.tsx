import { cn } from "@/lib/cn";
import { euros } from "@/lib/money";
import { dueDay, titleOf } from "@/lib/payments/describe";
import type { PaymentPlan } from "@/lib/payments/types";
import { useTexts, useTextsLocale } from "../Texts";

type Line = PaymentPlan["lines"][number];

const ROW = "grid-cols-4 @min-[32rem]:grid-cols-[minmax(0,1fr)_repeat(4,5.5rem)]";
const NAME = "col-span-full @min-[32rem]:col-span-1";
const MONEY = "tabular-nums @min-[20rem]:text-right";

/**
 * Each payment of a plan, from what the fee is to what would be asked for. Three ways, by the room there is and not by
 * the window: a list of values with their names; the payment over its values; and one column for each thing. Changing
 * `display` takes the table's meaning away from screen readers in some browsers, so every part says its role.
 */
export function PlanLines({ plan: { lines, totalCents } }: { plan: PaymentPlan }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const noDiscount = (
    <>
      <span aria-hidden="true">–</span>
      <span className="sr-only">{t("plans.noDiscount")}</span>
    </>
  );
  const columns = [
    { id: "due", label: t("payments.due"), style: "", value: (line: Line) => dueDay(line.dueDate, locale) },
    { id: "base", label: t("plans.base"), style: MONEY, value: (line: Line) => euros(line.baseCents, locale) },
    {
      id: "discount",
      label: t("payment.discount"),
      style: cn(MONEY, "text-ink-soft"),
      value: (line: Line) => (line.siblingDiscountCents > 0 ? `−${euros(line.siblingDiscountCents, locale)}` : noDiscount),
    },
    {
      id: "asked",
      label: t("plans.asked"),
      style: cn(MONEY, "text-strong"),
      value: (line: Line) => (line.amountCents === 0 ? t("plans.notAsked") : euros(line.amountCents, locale)),
    },
  ];
  return (
    <div className="@container rounded-card border border-line">
      <table role="table" className="block w-full text-left">
        <thead role="rowgroup" className="sr-only @min-[20rem]:not-sr-only @min-[20rem]:block">
          <tr role="row" className={cn("grid gap-x-3 px-3 py-2", ROW)}>
            <th role="columnheader" scope="col" className={cn("text-label text-ink-soft sr-only @min-[32rem]:not-sr-only", NAME)}>{t("plans.payment")}</th>
            {columns.map(({ id, label, style }) => (
              <th key={id} role="columnheader" scope="col" className={cn(style, "text-label text-ink-soft")}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block">
          {lines.map((line) => (
            <tr key={line.id} role="row" className={cn("block border-t border-line px-3 py-2 first:border-t-0 @min-[20rem]:grid @min-[20rem]:gap-x-3 @min-[20rem]:first:border-t", ROW)}>
              <td role="cell" className={cn("block py-1 text-strong", NAME)}>{titleOf(t, line)}</td>
              {columns.map(({ id, label, style, value }) => (
                <td key={id} role="cell" className={cn("flex flex-wrap justify-between gap-x-3 py-1 @min-[20rem]:block", style)}>
                  {/* Screen readers already get it from the header. */}
                  <span aria-hidden="true" className="text-label text-ink-soft @min-[20rem]:hidden">
                    {label}
                  </span>
                  <span>{value(line)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex justify-between gap-4 border-t border-line px-3 py-3 text-heading">
        <span>{t("plans.total")}</span>
        <span className="tabular-nums">{euros(totalCents, locale)}</span>
      </p>
    </div>
  );
}
