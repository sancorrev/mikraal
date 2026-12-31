"use client";

import { shortDate } from "@mikraal/common/formats";
import { useCallback, useRef, useState } from "react";
import { fullDate, todayIn } from "@/lib/dates";
import { ROUTES } from "@/lib/navigation/routes";
import { decide } from "@/lib/requests/overtaken";
import { rightsDesk } from "@/lib/rights-requests";
import { askedBy, closedOf, dayGap, erasureDay, longDay } from "@/lib/rights-requests/describe";
import type { RightsRequest, WithdrawalSummary } from "@/lib/rights-requests/types";
import { roster } from "@/lib/roster";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FormPanel } from "../FormPanel";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ShortField } from "../ShortField";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { KeptList } from "./KeptList";

interface Loaded {
  name: string;
  surnames: string;
  /** What the family has asked for, if it has. */
  request?: RightsRequest;
  summary: WithdrawalSummary;
}

/** Handling a withdrawal: from the record, or from what the family asked. What it closes changes with the last day. */
export function WithdrawPage({ id }: { id: string }) {
  const t = useTexts();
  const [loaded, reload] = useResource(
    useCallback(
      async (signal: AbortSignal): Promise<Loaded> => {
        const [{ name, surnames }, open, summary] = await Promise.all([roster.member(id, signal), rightsDesk.open(signal), rightsDesk.summary(id, undefined, signal)]);
        return { name, surnames, summary, request: open.find(({ member }) => member?.personId === id) };
      },
      [id],
    ),
  );
  const full = loaded.status === "ready" ? `${loaded.data.name} ${loaded.data.surnames}` : undefined;
  return (
    <KraalPage
      title={full ? t("leave.title", { name: full }) : t("leave.open")}
      trail={[{ label: t("nav.roster"), href: ROUTES.roster }, { label: full ?? t("roster.member"), href: `${ROUTES.roster}/${id}` }]}
    >
      <ResourceView resource={loaded} onRetry={reload}>
        {(data) => <Withdrawal {...data} onOvertaken={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Withdrawal({ name, request, summary: initial, onOvertaken }: Loaded & { onOvertaken: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { workspace, refreshSummary } = useFrame();
  const { timeZone } = workspace.group;
  const { memberId, lastPossibleDay } = initial;
  // One for the whole screen: sending it again after losing the answer is the same withdrawal.
  const withdrawalId = useRef(uuidv7()).current;
  const [day, setDay] = useState(initial.lastDay);
  const [isGapShown, setIsGapShown] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [done, setDone] = useState<string>();
  const form = useRef<HTMLDivElement>(null);

  const gap = initial.alreadyWithdrawn ? undefined : dayGap(day, initial);
  const [summary, reload] = useResource(useCallback((signal: AbortSignal) => (gap || day === initial.lastDay ? Promise.resolve(initial) : rightsDesk.summary(memberId, day, signal)), [gap, day, initial, memberId]));

  const erases = request?.kind === "erasure";
  const hasDay = gap === undefined;
  const date = hasDay ? longDay(day, locale) : "";
  const erasure = hasDay ? longDay(erasureDay(day, todayIn(timeZone)), locale) : "";
  const label = erases ? t("leave.do.erase") : t("leave.do", { name });
  const isPast = initial.lastDay < todayIn(timeZone);
  const missing = isGapShown && gap ? t(`leave.${gap}`, { date: lastPossibleDay ? fullDate(lastPossibleDay, timeZone, locale) : "" }) : undefined;

  const review = () => {
    setIsGapShown(true);
    if (gap) form.current?.querySelector("input")?.focus();
    else setIsAsking(true);
  };
  const send = () => decide(() => (request ? rightsDesk.accept(request.id, day) : rightsDesk.withdraw(memberId, { id: withdrawalId, lastDay: day })), async () => t(request ? "rights.overtaken" : "leave.overtaken"));

  const who = request && askedBy(request);
  const asked = request && shortDate(request.submittedAt, timeZone, locale);
  const canGoOn = !done && (!initial.alreadyWithdrawn || request !== undefined);
  return (
    <>
      <PageLayout
        summary={
          !done && (
            <Section level={2} title={t(request ? "leave.asked" : "leave.direct")}>
              {request && asked ? (
                <>
                  <p>{t(erases ? "leave.asked.erasure" : "leave.asked.withdrawal")} {who ? t("rights.askedBy", { who, date: asked }) : t("rights.asked", { date: asked })}.</p>
                  {erases && <p className="text-small text-ink-soft">{t("leave.asked.erasure.when")}</p>}
                </>
              ) : (
                <p>{t("leave.direct.text")}</p>
              )}
            </Section>
          )
        }
        actions={
          canGoOn && (
            <>
              <Button variant="primary" size="lg" onClick={review}>{label}</Button>
              <p className="text-small text-ink-soft">{t("leave.until", { name })}</p>
            </>
          )
        }
      >
        <DoneNotice text={done} />
        {done ? (
          <Section level={2} title={t("leave.done.title")}>
            <Facts facts={[{ label: t("leave.day"), value: date }, ...(erases ? [{ label: t("leave.done.erasure"), value: erasure }] : [])]} />
          </Section>
        ) : initial.alreadyWithdrawn ? (
          <Notice>
            <p>{t(isPast ? "leave.already.was" : "leave.already", { date })}</p>
          </Notice>
        ) : (
          <FormPanel>
            <div ref={form} className="tablet:w-1/2 desktop:w-1/3">
              <ShortField
                field="lastDay"
                type="date"
                label={t("leave.day")}
                help={lastPossibleDay && t("leave.day.help", { date: fullDate(lastPossibleDay, timeZone, locale) })}
                value={day}
                isRequired
                missing={missing}
                onChange={(value) => {
                  setDay(value);
                  setIsGapShown(false);
                }}
              />
            </div>
          </FormPanel>
        )}
        <ResourceView resource={summary} onRetry={reload}>
          {(now) => (
            <>
              {!done && !initial.alreadyWithdrawn && <Closes summary={now} />}
              <KeptList level={2} summary={now} erases={erases} />
            </>
          )}
        </ResourceView>
        {!request && canGoOn && (
          <Notice>
            <p>{t("leave.direct.erase")}</p>
          </Notice>
        )}
      </PageLayout>
      <ReviewDialog isOpen={isAsking} onOpenChange={setIsAsking}>
        <DecisionForm
          title={label}
          description={erases ? t("leave.confirm.text.erase", { date, erasure }) : t("leave.confirm.text", { date })}
          confirmLabel={t(erases ? "leave.confirm.erase" : "leave.confirm")}
          onConfirm={send}
          onDone={() => {
            setIsAsking(false);
            setDone(t("leave.done", { date }));
            refreshSummary();
          }}
          onOvertaken={() => {
            setIsAsking(false);
            onOvertaken();
          }}
        />
      </ReviewDialog>
    </>
  );
}

function Closes({ summary }: { summary: WithdrawalSummary }) {
  const t = useTexts();
  const closed = closedOf(t, summary);
  return (
    <Section level={2} title={t("leave.closes")}>
      {closed.length === 0 ? <p>{t("leave.closes.none")}</p> : (
        <ul className="flex flex-col divide-y divide-line">
          {closed.map(({ key, what, how }) => (
            <li key={key} className="grid gap-x-4 py-2 first:pt-0 last:pb-0 @min-[40rem]:grid-cols-[12rem_minmax(0,1fr)]">
              <span className="text-strong tabular-nums">{what}</span>
              <span className="text-ink-soft">{how}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
