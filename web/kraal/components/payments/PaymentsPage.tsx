"use client";

import { HandCoins, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EVERY, type Option } from "@/lib/choices";
import { orders } from "@/lib/orders";
import { control, fees, ledger, payments, treasury } from "@/lib/payments";
import { ACCOUNT } from "@/lib/payments/routes";
import { FILTERS, type PaymentFilter, type TreasurySettings } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { useSettled } from "@/lib/use-settled";
import { DoneNotice } from "../DoneNotice";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { SearchField } from "../SearchField";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { AskPayment } from "./AskPayment";
import { MoneyStrip } from "./MoneyStrip";
import { PaymentsTable } from "./PaymentsTable";
import { AccountPanel, ControlPanel, FeesPanel, LedgerPanel, OrdersPanel } from "./SidePanels";
import { usePayments } from "./use-payments";

const everybody = (signal: AbortSignal) => control.board({}, signal);
const thisRound = (signal: AbortSignal) => ledger.of(undefined, signal);

/** What is asked for and what came in. What waits for the treasury goes first. */
export function PaymentsPage() {
  const t = useTexts();
  const [settings, reload] = useResource(treasury.current);
  const [isAsking, setIsAsking] = useState(false);
  const hasAccount = settings.status === "ready" && settings.data.account !== undefined;
  return (
    <KraalPage title={t("nav.payments")} action={hasAccount ? { label: t("payments.new"), icon: HandCoins, onSelect: () => setIsAsking(true) } : undefined}>
      <ResourceView resource={settings} onRetry={reload}>
        {(data) => (data.account ? <Board settings={data} isAsking={isAsking} onAsking={setIsAsking} /> : <NoAccount />)}
      </ResourceView>
    </KraalPage>
  );
}

/** Until there is one, nothing can be asked for: it is the only thing to do. */
function NoAccount() {
  const t = useTexts();
  return (
    <>
      <Notice
        tone="attention"
        action={
          <Button asChild size="sm">
            <Link href={ACCOUNT}>{t("payments.noAccount.add")}</Link>
          </Button>
        }
      >
        <p>{t("payments.noAccount")}</p>
      </Notice>
      <Card>
        <StateMessage icon={HandCoins} title={t("payments.empty.title")} text={t("payments.empty.noAccount")} />
      </Card>
    </>
  );
}

interface BoardProps {
  settings: TreasurySettings;
  isAsking: boolean;
  onAsking: (isAsking: boolean) => void;
}

function Board({ settings, isAsking, onAsking }: BoardProps) {
  const t = useTexts();
  const [which, setWhich] = useState<PaymentFilter | typeof EVERY>(EVERY);
  const [written, setWritten] = useState("");
  const [done, setDone] = useState<string>();
  const [summary, reloadSummary] = useResource(payments.summary);
  const [active, reloadFees] = useResource(fees.list);
  const [forms, reloadForms] = useResource(orders.list);
  const [board, reloadBoard] = useResource(everybody);
  const [book, reloadBook] = useResource(thisRound);
  const search = useSettled(written);
  const list = usePayments(which === EVERY ? undefined : which, search);
  const isNarrowed = which !== EVERY || search.trim() !== "";
  const options: Option<PaymentFilter | typeof EVERY>[] = [{ id: EVERY, label: t("payments.filter.all") }, ...FILTERS.map((id) => ({ id, label: t(`payments.filter.${id}`) }))];
  return (
    <PageLayout
      actions={
        <>
          <ControlPanel board={board} onRetry={reloadBoard} />
          <LedgerPanel book={book} onRetry={reloadBook} />
          <FeesPanel fees={active} onRetry={reloadFees} />
          <OrdersPanel forms={forms} onRetry={reloadForms} />
          <AccountPanel settings={settings} />
        </>
      }
    >
      <DoneNotice text={done} />
      <ResourceView resource={summary} onRetry={reloadSummary}>
        {(data) => <MoneyStrip summary={data} onRefunds={() => setWhich("refund-due")} />}
      </ResourceView>
      <Toolbar>
        <SearchField label={t("payments.search")} value={written} onChange={setWritten} className="compact:w-[19rem]" />
        <FilterSelect label={t("payments.filter")} options={options} value={which} every={EVERY} onChange={setWhich} />
      </Toolbar>
      <ResourceView resource={list.resource} onRetry={list.reload}>
        {() => (
          <PaymentsTable
            rows={list.rows}
            hasMore={list.hasMore}
            more={list.more}
            empty={
              <Card>
                {isNarrowed ? (
                  <StateMessage icon={Search} title={t("payments.none.title")} text={t("payments.none.text")} />
                ) : (
                  <StateMessage icon={HandCoins} title={t("payments.empty.title")} text={t("payments.empty.text")} />
                )}
              </Card>
            }
          />
        )}
      </ResourceView>
      <ReviewDialog isOpen={isAsking} onOpenChange={onAsking}>
        <AskPayment
          onDone={(text) => {
            onAsking(false);
            setDone(text);
            list.reload();
            reloadSummary();
            reloadBoard();
          }}
        />
      </ReviewDialog>
    </PageLayout>
  );
}
