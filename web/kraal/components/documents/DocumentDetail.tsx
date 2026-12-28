"use client";

import { useCallback, useState } from "react";
import { fullDate, moment } from "@/lib/dates";
import { documents } from "@/lib/documents";
import type { Adjustment, Review } from "@/lib/documents/types";
import type { MessageKey, Translate } from "@/lib/i18n";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { ProblemText } from "../ProblemText";
import { Resolved } from "../requests/Resolved";
import { ChangeComparison, type ComparedField } from "../review/ChangeComparison";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewActions } from "../review/ReviewActions";
import { ReviewHeader } from "../review/ReviewHeader";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { AdjustDialog } from "./AdjustDialog";
import { FilesPanel } from "./FilesPanel";

interface DocumentDetailProps {
  id: string;
  onSettled: (id: string, text: string) => void;
}

export function DocumentDetail({ id, onSettled }: DocumentDetailProps) {
  const [resource, reload] = useResource(useCallback((signal: AbortSignal) => documents.one(id, signal), [id]));
  return (
    <ResourceView resource={resource} onRetry={reload}>
      {(review) => <Loaded review={review} onOvertaken={reload} onSettled={(text) => onSettled(id, text)} />}
    </ResourceView>
  );
}

interface LoadedProps {
  review: Review;
  /** Somebody else has resolved it: what is on screen is old. */
  onOvertaken: () => void;
  onSettled: (text: string) => void;
}

type Answer = "approve" | "adjust" | "reject";
const DONE: Readonly<Record<Answer, MessageKey>> = {
  approve: "documents.done.approve",
  adjust: "documents.done.adjust",
  reject: "documents.done.reject",
};

/** What was in force and what has arrived, the files of both, and the answers. */
function Loaded({ review, onOvertaken, onSettled }: LoadedProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { group, person } = useFrame().workspace;
  const [asking, setAsking] = useState<Exclude<Answer, "approve">>();
  const { summary, request, current } = review;
  const names = { document: summary.documentType.name, name: `${summary.member.name} ${summary.member.surnames}` };
  const at = (value: string) => moment(value, group.timeZone, locale);
  const describe = (one: Review) => outcomeText(t, one, person.accountId, at);

  const send = async (answer: Answer, act: () => Promise<unknown>) => {
    await decide(act, async () => {
      const now = describe(await documents.one(summary.id));
      onOvertaken();
      return now;
    });
    onSettled(t(DONE[answer], names));
  };
  const approval = useAction(() => send("approve", () => documents.approve(summary.id)));
  const dialog = (answer: Exclude<Answer, "approve">) => ({
    isOpen: asking === answer,
    onOpenChange: (isOpen: boolean) => setAsking(isOpen ? answer : undefined),
    onOvertaken: onSettled,
  });

  return (
    <div className="flex flex-col gap-5">
      <ReviewHeader title={t("documents.of", names)}>
        {[
          summary.member.section?.name,
          request.submittedBy
            ? t("documents.sentBy", { person: `${request.submittedBy.name} ${request.submittedBy.surnames}`, date: at(request.submittedAt) })
            : t("documents.sent", { date: at(request.submittedAt) }),
        ].filter(Boolean).join(" · ")}
      </ReviewHeader>
      {current && <p>{t("documents.stillCurrent", { date: fullDate(current.approvedAt, group.timeZone, locale) })}</p>}
      <ChangeComparison label={t("documents.of", names)} fields={comparedFields(t, review, (day) => fullDate(day, group.timeZone, locale))} />
      <FilesPanel current={current?.content.files} submitted={request.submitted.files} isMedical={summary.documentType.category === "medical"} />
      {summary.status === "submitted" ? (
        <>
          {/* If somebody got there first, the detail is loaded again and says it itself. */}
          {!(approval.problem instanceof Overtaken) && <ProblemText problem={approval.problem} />}
          <ReviewActions
            approveLabel={t("documents.approve")}
            isBusy={approval.isBusy}
            onApprove={() => void approval.run()}
            onAdjust={() => setAsking("adjust")}
            onReject={() => setAsking("reject")}
          />
        </>
      ) : (
        <div role="status">
          <Resolved what={describe(review)} onContinue={() => onSettled(describe(review))} />
        </div>
      )}
      <AdjustDialog
        {...dialog("adjust")}
        title={t("documents.adjust.title", names)}
        submitted={request.submitted}
        onConfirm={(adjustment: Adjustment) => send("adjust", () => documents.adjust(summary.id, adjustment))}
      />
      <ReasonDialog
        {...dialog("reject")}
        title={t("documents.reject.title", names)}
        description={t(current ? "documents.reject.textCurrent" : "documents.reject.text")}
        confirmLabel={t("documents.reject")}
        isReadByFamily
        onConfirm={(reason) => send("reject", () => documents.reject(summary.id, reason))}
      />
    </div>
  );
}

function comparedFields(t: Translate, { current, request: { submitted } }: Review, day: (value: string) => string): ComparedField[] {
  const pages = (count: number) => t(count === 1 ? "documents.oneFile" : "documents.files", { count });
  const before = current?.content;
  const expires = { current: before?.expiresOn && day(before.expiresOn), proposed: submitted.expiresOn && day(submitted.expiresOn) };
  return [
    ...(expires.current || expires.proposed ? [{ id: "expiry", label: t("documents.expiresOn"), ...expires }] : []),
    { id: "files", label: t("documents.filesField"), current: before && pages(before.files.length), proposed: pages(submitted.files.length) },
  ];
}

/** Who got there first. The contract gives the account, not the name: only one's own can be told apart. */
function outcomeText(t: Translate, { summary: { status }, request }: Review, myAccount: string, at: (value: string) => string): string {
  const date = request.resolvedAt ? at(request.resolvedAt) : "";
  if (status === "withdrawn") return t("documents.outcome.withdrawn");
  if (status === "submitted") return t("documents.outcome.changed");
  return t(`documents.outcome.${request.resolvedBy === myAccount ? "mine" : "other"}.${status}`, { date });
}
