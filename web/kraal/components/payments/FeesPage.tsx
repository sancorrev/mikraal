"use client";

import { Plus, Wallet } from "lucide-react";
import type { Locale, Translate } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { fees } from "@/lib/payments";
import { collected, feeState, partsOf, whomOf } from "@/lib/payments/describe";
import { feeHref, NEW_FEE, PAYMENTS } from "@/lib/payments/routes";
import type { Fee } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { DataTable, type Column } from "../DataTable";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Card } from "../ui/card";

/** What the group asks of everybody at once, and how much of it has come in. */
export function FeesPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const [all, reload] = useResource(fees.list);
  return (
    <KraalPage title={t("fees.title")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]} action={{ label: t("fees.new"), icon: Plus, href: NEW_FEE }}>
      <ResourceView resource={all} onRetry={reload}>
        {(rows) => (
          <DataTable
            label={t("fees.title")}
            rows={rows}
            columns={columns(t, locale)}
            rowId={({ id }) => id}
            rowName={({ title }) => title}
            rowHref={({ id }) => feeHref(id)}
            inBrief={(fee) => ({
              aside: euros(fee.amountCents, locale),
              details: [{ text: `${whomOf(t, fee, locale)} · ${partsOf(t, fee.instalments)}` }, { text: t("fees.collected.line", { amounts: collected(t, fee, locale) }) }],
              statuses: [feeState(t, fee)],
            })}
            footer={rows.length === 1 ? t("fees.one") : t("fees.count", { count: rows.length })}
            empty={
              <Card>
                <StateMessage icon={Wallet} title={t("fees.empty.title")} text={t("fees.empty.text")} />
              </Card>
            }
          />
        )}
      </ResourceView>
    </KraalPage>
  );
}

const columns = (t: Translate, locale: Locale): Column<Fee>[] => [
  { id: "title", header: t("fees.fee"), width: 12, cell: ({ title }) => <span className="text-strong">{title}</span> },
  {
    id: "amount",
    header: t("payments.amount"),
    width: 9,
    cell: ({ amountCents, instalments }) => (
      <>
        {euros(amountCents, locale)}
        <span className="text-ink-soft"> · {partsOf(t, instalments)}</span>
      </>
    ),
  },
  { id: "whom", header: t("fees.whom"), width: 11, cell: (fee) => whomOf(t, fee, locale) },
  { id: "members", header: t("fees.members"), width: 6, cell: ({ members }) => members },
  {
    id: "collected",
    header: t("fees.collected"),
    width: 13,
    cell: (fee) => (
      <span className="flex max-w-[15rem] flex-col gap-1 py-1">
        <span className="tabular-nums">{collected(t, fee, locale)}</span>
        <Meter value={fee.paidCents} max={fee.askedCents} tone="settled" />
      </span>
    ),
  },
  { id: "state", header: t("payments.state"), width: 11, cell: (fee) => <StatusChip {...feeState(t, fee)} /> },
];
