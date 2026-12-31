"use client";

import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { fullDate } from "@/lib/dates";
import type { Locale, Translate } from "@/lib/i18n";
import { euros, signedEuros } from "@/lib/money";
import { ledger } from "@/lib/payments";
import { LENGTHS } from "@/lib/payments/fee-draft";
import { PAYMENTS } from "@/lib/payments/routes";
import type { Ledger, LedgerSource, Movement } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { BrandPanel } from "../BrandPanel";
import { DataTable, type Column } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { FilterSelect } from "../FilterSelect";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { PageLayout } from "../PageLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Button } from "../ui/button";
import { Figure, Strip } from "./MoneyStrip";
import { MovementForm } from "./MovementForm";

/** What came in and what was spent in a round, without asking what there is in the bank: it is not the same. */
export function LedgerPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { workspace } = useFrame();
  // Without one, the server gives the open round. Only in the open one something can be written down.
  const [roundId, setRoundId] = useState<string>();
  const [book, reload] = useResource(useCallback((signal: AbortSignal) => ledger.of(roundId, signal), [roundId]));
  const [isRecording, setIsRecording] = useState(false);
  const [voiding, setVoiding] = useState<Movement>();
  const [done, setDone] = useState<string>();
  const settle = (text: string) => {
    setDone(text);
    reload();
  };
  const isOpenRound = book.status === "ready" && workspace.group.round === book.data.round.name;
  return (
    <KraalPage
      title={t("ledger.title")}
      trail={[{ label: t("nav.payments"), href: PAYMENTS }]}
      action={isOpenRound ? { label: t("ledger.record"), icon: Plus, onSelect: () => setIsRecording(true) } : undefined}
    >
      <ResourceView resource={book} onRetry={reload}>
        {(data) => (
          <PageLayout summary={<Result book={data} />}>
            <DoneNotice text={done} />
            {data.rounds.length > 1 && (
              <Toolbar>
                <FilterSelect
                  label={t("ledger.round")}
                  options={data.rounds.map(({ id, name }) => ({ id, label: name }))}
                  value={data.round.id}
                  onChange={(id) => {
                    setDone(undefined);
                    setRoundId(id);
                  }}
                />
              </Toolbar>
            )}
            <Totals book={data} />
            <Sources sources={data.sources} />
            <Movements movements={data.movements} onVoid={isOpenRound ? setVoiding : undefined} />
          </PageLayout>
        )}
      </ResourceView>
      <ReviewDialog isOpen={isRecording} onOpenChange={setIsRecording}>
        <MovementForm
          onDone={(text) => {
            setIsRecording(false);
            settle(text);
          }}
        />
      </ReviewDialog>
      <ReasonDialog
        isOpen={voiding !== undefined}
        onOpenChange={() => setVoiding(undefined)}
        title={voiding ? t("ledger.void.title", { concept: voiding.concept, amount: euros(voiding.amountCents, locale) }) : ""}
        description={t("ledger.void.text")}
        confirmLabel={t("ledger.void")}
        isReadByFamily={false}
        maxLength={LENGTHS.note}
        onConfirm={async (reason) => {
          if (!voiding) return;
          await ledger.voidOne(voiding.id, reason);
          settle(t("ledger.void.done"));
        }}
      />
    </KraalPage>
  );
}

function Result({ book: { round, resultCents } }: { book: Ledger }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <>
      <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
        <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
          <p className="text-title tabular-nums max-tablet:text-heading">{signedEuros(resultCents, locale)}</p>
          <p>{t("ledger.result.of", { round: round.name })}</p>
        </div>
      </BrandPanel>
      <p className="text-small text-ink-soft">{t("ledger.notBank")}</p>
    </>
  );
}

function Totals({ book: { familiesCents, otherIncomeCents, expenseCents, refundedCents } }: { book: Ledger }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <Strip>
      <Figure label={t("ledger.families")} value={signedEuros(familiesCents, locale)} note={t("ledger.families.note")} />
      <Figure label={t("ledger.otherIncome")} value={signedEuros(otherIncomeCents, locale)} note={t("ledger.recorded")} />
      <Figure label={t("ledger.expense")} value={signedEuros(-expenseCents, locale)} note={t("ledger.recorded")} />
      <Figure label={t("ledger.refunded")} value={signedEuros(-refundedCents, locale)} note={t("ledger.refunded.note")} />
    </Strip>
  );
}

const nameOfSource = (t: Translate, { source }: Pick<LedgerSource, "source">) => source?.title ?? t("ledger.source.single");
const cameIn = ({ paidCents, otherIncomeCents }: LedgerSource) => paidCents + otherIncomeCents;
const wentOut = ({ expenseCents, refundedCents }: LedgerSource) => expenseCents + refundedCents;

/** Whether a camp paid for itself: what the families paid for each thing against what was spent on it. */
function Sources({ sources }: { sources: readonly LedgerSource[] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <section aria-labelledby="ledger-sources" className="flex flex-col gap-3">
      <h2 id="ledger-sources" className="text-strong">{t("ledger.sources")}</h2>
      <DataTable
        label={t("ledger.sources")}
        rows={sources}
        columns={sourceColumns(t, locale)}
        rowId={({ source }) => source?.id ?? "single"}
        rowName={(one) => nameOfSource(t, one)}
        inBrief={(one) => ({
          aside: signedEuros(one.resultCents, locale),
          details: [{ text: t("ledger.source.inOut", { in: euros(cameIn(one), locale), out: euros(wentOut(one), locale) }) }],
          statuses: [],
        })}
        empty={<p className="text-ink-soft">{t("ledger.source.none")}</p>}
      />
    </section>
  );
}

const sourceColumns = (t: Translate, locale: Locale): Column<LedgerSource>[] => [
  {
    id: "source",
    header: t("ledger.source"),
    width: 14,
    cell: (one) => (
      <>
        <span className="text-strong">{nameOfSource(t, one)}</span>
        {one.payments > 0 && <span className="text-ink-soft"> · {one.payments === 1 ? t("ledger.source.payments.one") : t("ledger.source.payments.many", { count: one.payments })}</span>}
      </>
    ),
  },
  { id: "in", header: t("ledger.in"), width: 7, cell: (one) => <span className="tabular-nums">{euros(cameIn(one), locale)}</span> },
  { id: "out", header: t("ledger.expense"), width: 7, cell: (one) => <span className="tabular-nums">{euros(wentOut(one), locale)}</span> },
  { id: "result", header: t("ledger.result"), width: 7, cell: ({ resultCents }) => <span className="text-strong tabular-nums">{signedEuros(resultCents, locale)}</span> },
];

function Movements({ movements, onVoid }: { movements: readonly Movement[]; onVoid: ((movement: Movement) => void) | undefined }) {
  const t = useTexts();
  return (
    <Section level={2} title={t("ledger.movements")}>
      {movements.length === 0 ? (
        <p className="text-ink-soft">{t("ledger.movements.none")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {movements.map((movement) => (
            <MovementLine key={movement.id} movement={movement} onVoid={onVoid && !movement.voidedAt ? () => onVoid(movement) : undefined} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function MovementLine({ movement: { kind, concept, amountCents, date, source, voidedAt, voidReason }, onVoid }: { movement: Movement; onVoid: (() => void) | undefined }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const isVoid = voidedAt !== undefined;
  const amount = signedEuros(kind === "expense" ? -amountCents : amountCents, locale);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0 compact:py-2">
      <div className="min-w-0 flex-1 basis-[14rem]">
        <p className={isVoid ? "text-ink-soft" : "text-strong"}>{concept}</p>
        <p className="text-small text-ink-soft">{[fullDate(date, timeZone, locale), source?.title].filter(Boolean).join(", ")}</p>
        {isVoid && <p className="text-small text-ink-soft">{t("ledger.voided", { reason: voidReason ?? "" })}</p>}
      </div>
      <span className={isVoid ? "text-ink-soft tabular-nums line-through" : "text-strong tabular-nums"}>{amount}</span>
      <span className="flex tablet:min-w-[5.5rem] tablet:justify-end">
        {onVoid && (
          <Button size="sm" variant="ghost" aria-label={t("ledger.void.one", { concept })} onClick={onVoid}>
            {t("ledger.void")}
          </Button>
        )}
      </span>
    </li>
  );
}
