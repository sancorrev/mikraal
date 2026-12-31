"use client";

import { shortDate } from "@mikraal/common/formats";
import Link from "next/link";
import { useCallback, useState } from "react";
import { moment, todayIn } from "@/lib/dates";
import { relationshipText } from "@/lib/relationship";
import { decide } from "@/lib/requests/overtaken";
import { rightsDesk } from "@/lib/rights-requests";
import { askedBy, askedFor, dayOf, erasureDay, longDay, memberName, stateOf, termOf } from "@/lib/rights-requests/describe";
import { withdrawalHref } from "@/lib/rights-requests/routes";
import type { RightsRequestDetail as Detail, WithdrawalSummary } from "@/lib/rights-requests/types";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { DecisionForm } from "../review/DecisionForm";
import { DetailLayout } from "../review/DetailLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewDialog } from "../review/ReviewDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { KeptList } from "./KeptList";

interface Loaded {
  detail: Detail;
  /** Only when what is decided here is the deletion. */
  summary?: WithdrawalSummary;
}
async function load(id: string, signal: AbortSignal): Promise<Loaded> {
  const detail = await rightsDesk.one(id, signal);
  const { status, kind, member } = detail.request;
  const decidesErasure = status === "submitted" && kind === "erasure" && !detail.inGroup && member;
  return { detail, summary: decidesErasure ? await rightsDesk.summary(member.personId, undefined, signal) : undefined };
}

export function RightsRequestDetail({ id, onSettled }: { id: string; onSettled: (text: string) => void }) {
  const [loaded, reload] = useResource(useCallback((signal: AbortSignal) => load(id, signal), [id]));
  return (
    <ResourceView resource={loaded} onRetry={reload}>
      {(data) => <Shown {...data} onSettled={onSettled} />}
    </ResourceView>
  );
}

const ROW = "flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0";

function Shown({ detail, summary, onSettled }: Loaded & { onSettled: (text: string) => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [asks, setAsks] = useState<"reject" | "accept">();
  const { request, inGroup, lastDay, guardians, history } = detail;
  const name = memberName(t, request);
  const first = request.member?.name ?? name;
  const isOpen = request.status === "submitted";
  // What was asked for, once answered: whoever had a last day after asking was still in.
  const asked = askedFor(request, isOpen ? inGroup : lastDay === undefined ? inGroup : lastDay >= dayOf(request.submittedAt, timeZone));
  const day = (value: string) => shortDate(value, timeZone, locale);
  const who = askedBy(request);
  const others = guardians.filter((one) => !one.asked).map(({ person }) => `${person.name} ${person.surnames}`);
  const overtaken = async () => t("rights.overtaken");
  const where = isOpen && !inGroup ? (summary ? t("rights.gone.since", { date: day(summary.lastDay) }) : t("rights.gone")) : request.section?.name;
  const erases = asked === "only-erasure";
  const close = (isShown: boolean) => !isShown && setAsks(undefined);

  return (
    <>
      <DetailLayout
        header={
          <ReviewHeader title={t(`rights.title.${asked}`, { name })}>
            {[where, who ? t("rights.askedBy", { who, date: day(request.submittedAt) }) : t("rights.asked", { date: day(request.submittedAt) })].filter(Boolean).join(" · ")}
          </ReviewHeader>
        }
        state={isOpen ? <LastDay request={request} /> : <Answer detail={detail} />}
        actions={
          isOpen && (
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              {inGroup && request.member ? (
                <Button asChild variant="primary" size="lg">
                  <Link href={withdrawalHref(request.member.personId)} prefetch={false}>{t("rights.withdraw")}</Link>
                </Button>
              ) : (
                <Button variant="primary" size="lg" onClick={() => setAsks("accept")}>{t(erases ? "rights.erase" : "rights.accept")}</Button>
              )}
              <Button size="lg" onClick={() => setAsks("reject")}>{t("rights.reject")}</Button>
            </div>
          )
        }
      >
        {isOpen && request.overdue && (
          <Notice tone="attention">
            <p>{t("rights.late", { date: day(request.answerBy) })}</p>
          </Notice>
        )}
        {isOpen && others.length > 0 && (
          <Notice>
            <p>{t(others.length === 1 ? "rights.other.one" : "rights.other.many", { names: new Intl.ListFormat(locale).format(others), name: first })}</p>
          </Notice>
        )}
        {isOpen && (
          <Section title={t("rights.what")}>
            <p>{t(`rights.what.${asked}`, { name: first })}</p>
          </Section>
        )}
        {summary && <KeptList summary={summary} erases />}
        {isOpen && inGroup && guardians.length > 0 && (
          <Section title={t("rights.guardians")}>
            <ul className="flex flex-col divide-y divide-line">
              {guardians.map(({ person, relationship, asked: hasAsked }) => {
                const kinship = relationshipText(t, relationship);
                return (
                  <li key={person.personId} className={ROW}>
                    <span>
                      <span className="text-strong">{person.name} {person.surnames}</span>
                      {kinship && <span className="text-ink-soft"> · {kinship}</span>}
                    </span>
                    {hasAsked && <span className="text-small text-ink-soft">{t("rights.guardians.asked")}</span>}
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
        <Section title={t("rights.history")}>
          <ol className="flex flex-col divide-y divide-line">
            {[...history].reverse().map(({ status, at, by }) => (
              <li key={status} className={ROW}>
                <span>{by ? t(`rights.step.${status}`, { who: `${by.name} ${by.surnames}` }) : t(status === "completed" ? "rights.step.completed" : `rights.step.${status}.nobody`)}</span>
                <span className="text-small text-ink-soft tabular-nums">{moment(at, timeZone, locale)}</span>
              </li>
            ))}
          </ol>
        </Section>
      </DetailLayout>
      <ReasonDialog
        isOpen={asks === "reject"}
        onOpenChange={close}
        title={t("rights.reject.title", { name: first })}
        description={t("rights.reject.text", { name: first })}
        confirmLabel={t("rights.reject.confirm")}
        isReadByFamily
        onConfirm={(reason) =>
          decide(async () => {
            await rightsDesk.reject(request.id, reason);
            onSettled(t("rights.rejected"));
          }, overtaken)
        }
        onOvertaken={onSettled}
      />
      <ReviewDialog isOpen={asks === "accept"} onOpenChange={close}>
        <DecisionForm
          title={t(erases ? "rights.erase.title" : "rights.accept.title", { name: first })}
          description={t(erases ? "rights.erase.text" : "rights.accept.text")}
          confirmLabel={t(erases ? "rights.erase" : "rights.accept")}
          onConfirm={() => decide(() => rightsDesk.accept(request.id), overtaken)}
          onDone={() => onSettled(t(erases ? "rights.erase.done" : "rights.accept.done", { name: first }))}
          onOvertaken={onSettled}
        />
      </ReviewDialog>
    </>
  );
}

function LastDay({ request }: Pick<Detail, "request">) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { text, isPressing } = termOf(t, request, todayIn(timeZone));
  return (
    <div>
      <p className="text-label text-ink-soft">{t("rights.lastDay")}</p>
      <p className="text-title tabular-nums">{shortDate(request.answerBy, timeZone, locale)}</p>
      <p className={isPressing ? "text-small-strong text-attention-ink" : "text-small text-ink-soft"}>{text}</p>
    </div>
  );
}

/** How it ended, and what is still to come. */
function Answer({ detail: { request, lastDay, reason } }: { detail: Detail }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const date = (day: string) => longDay(day, locale);
  const lines: string[] = [];
  if (request.status === "rejected" && reason) lines.push(`«${reason}»`);
  if (request.status === "cancelled") lines.push(t("rights.answer.cancelled"));
  if (request.status === "accepted" || request.status === "completed") {
    if (lastDay) lines.push(t(lastDay < todayIn(timeZone) ? "rights.answer.lastDayWas" : "rights.answer.lastDay", { date: date(lastDay) }));
    if (request.kind === "erasure") {
      lines.push(request.status === "completed" || !request.resolvedAt ? t("rights.answer.erased") : t("rights.answer.erasing", { date: date(erasureDay(lastDay, dayOf(request.resolvedAt, timeZone))) }));
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <StatusChip {...stateOf(t, request)} className="self-start" />
      {lines.map((line) => <p key={line} className="wrap-anywhere">{line}</p>)}
    </div>
  );
}
