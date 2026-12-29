"use client";

import { useCallback } from "react";
import { dataChanges } from "@/lib/data-changes";
import { approveAll, REASON_LENGTH, rejectAll } from "@/lib/data-changes/decisions";
import { fieldName, fieldText } from "@/lib/data-changes/describe";
import type { DataChange, FieldDecision } from "@/lib/data-changes/types";
import { fullDate, moment } from "@/lib/dates";
import type { Translate } from "@/lib/i18n";
import { Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { FamilyBlock } from "../Audience";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { ProblemText } from "../ProblemText";
import { Resolved } from "../requests/Resolved";
import { ChangeComparison, type ComparedField } from "../review/ChangeComparison";
import { DetailLayout } from "../review/DetailLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewActions } from "../review/ReviewActions";
import { ReviewHeader } from "../review/ReviewHeader";
import { useAnswers } from "../review/use-answers";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { PartDialog } from "./PartDialog";

interface DataChangeDetailProps {
  id: string;
  onSettled: (text: string) => void;
}

export function DataChangeDetail({ id, onSettled }: DataChangeDetailProps) {
  const [resource, reload] = useResource(useCallback((signal: AbortSignal) => dataChanges.one(id, signal), [id]));
  return (
    <ResourceView resource={resource} onRetry={reload}>
      {(change) => <Loaded change={change} onOvertaken={reload} onSettled={onSettled} />}
    </ResourceView>
  );
}

interface LoadedProps {
  change: DataChange;
  /** Somebody else has resolved it: what is on screen is old. */
  onOvertaken: () => void;
  onSettled: (text: string) => void;
}

/** What the family saw, what the record has now and what they propose, field by field, and the answers. */
function Loaded({ change, onOvertaken, onSettled }: LoadedProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { id, fields, member, submittedBy } = change;
  const name = { name: `${member.name} ${member.surnames}` };
  const day = (value: string) => fullDate(value, timeZone, locale);
  const at = (value: string) => moment(value, timeZone, locale);

  const answers = useAnswers({
    onSettled,
    whatHappened: async () => {
      const now = outcomeText(t, await dataChanges.one(id), at);
      onOvertaken();
      return now;
    },
  });
  const resolve = (decisions: FieldDecision[], done: string) => answers.send(() => dataChanges.resolve(id, decisions), done);
  const approval = useAction(() => resolve(approveAll(fields), t("dataChanges.done.approve", name)));

  return (
    <>
      <DetailLayout
        header={
          <ReviewHeader title={t("dataChanges.of", name)}>
            {[
              member.section?.name,
              t(`dataChanges.sent.${change.capacity}`, { person: `${submittedBy.name} ${submittedBy.surnames}`, date: at(change.submittedAt) }),
            ].filter(Boolean).join(" · ")}
          </ReviewHeader>
        }
        actions={
          change.canResolve ? (
            <div className="flex flex-col gap-3">
              {/* If somebody got there first, the detail is loaded again and says it itself. */}
              {!(approval.problem instanceof Overtaken) && <ProblemText problem={approval.problem} />}
              <ReviewActions
                isBusy={approval.isBusy}
                onApprove={() => void approval.run()}
                // With just one there are no parts: it is approved or not.
                onAdjust={fields.length > 1 ? () => answers.ask("adjust") : undefined}
                onReject={() => answers.ask("reject")}
              />
            </div>
          ) : (
            <div role="status">
              <Resolved what={outcomeText(t, change, at)} onContinue={() => onSettled(outcomeText(t, change, at))} />
            </div>
          )
        }
      >
        {change.canResolve && change.currentChanged.length > 0 && (
          <Notice tone="attention">
            <p>{t("dataChanges.meanwhile")}</p>
          </Notice>
        )}
        <ChangeComparison label={t("dataChanges.of", name)} fields={comparedFields(t, change, day)} />
        {change.outsideSectionAge && (
          <Notice tone="attention">
            <p>{t("dataChanges.outsideAge")}</p>
          </Notice>
        )}
        {!change.canResolve && <Decisions change={change} />}
      </DetailLayout>
      <PartDialog
        {...answers.dialog("adjust")}
        title={t("dataChanges.part.title", name)}
        fields={fields.map((field) => ({ field, name: fieldName(t, field), value: fieldText(change.value, field, day) ?? t("change.empty") }))}
        onConfirm={(decisions) => resolve(decisions, t("dataChanges.done.adjust", name))}
      />
      <ReasonDialog
        {...answers.dialog("reject")}
        title={t("dataChanges.reject.title", name)}
        description={t(fields.length > 1 ? "dataChanges.reject.textSeveral" : "dataChanges.reject.text")}
        confirmLabel={t("dataChanges.reject")}
        maxLength={REASON_LENGTH}
        isReadByFamily
        onConfirm={(reason) => resolve(rejectAll(fields, reason), t("dataChanges.done.reject", name))}
      />
    </>
  );
}

/** What was decided of each field, and the reasons, which the family reads. */
function Decisions({ change: { decisions } }: { change: DataChange }) {
  const t = useTexts();
  if (decisions.length === 0) return null;
  const reasons = decisions.flatMap(({ field, reason }) => (reason ? [{ label: fieldName(t, field), value: reason }] : []));
  return (
    <Section title={t("dataChanges.decisions")}>
      <Facts
        facts={decisions.map(({ field, decision }) => ({
          label: fieldName(t, field),
          value: <StatusChip kind={decision === "approve" ? "done" : "note"} label={t(`dataChanges.decision.${decision}`)} />,
        }))}
      />
      {reasons.length > 0 && (
        <FamilyBlock>
          <Facts facts={reasons} />
        </FamilyBlock>
      )}
    </Section>
  );
}

const comparedFields = (t: Translate, { fields, before, current, value, currentChanged }: DataChange, day: (date: string) => string): ComparedField[] =>
  fields.map((field) => ({
    id: field,
    label: fieldName(t, field),
    before: fieldText(before, field, day),
    isOvertaken: currentChanged.includes(field),
    current: fieldText(current, field, day),
    proposed: fieldText(value, field, day),
  }));

/** How it ended: who answered it and when, or that the family took it back. */
function outcomeText(t: Translate, { status, resolvedAt, resolvedBy }: DataChange, at: (value: string) => string): string {
  return t(`dataChanges.outcome.${status}`, {
    person: resolvedBy ? `${resolvedBy.name} ${resolvedBy.surnames}` : t("dataChanges.someone"),
    date: resolvedAt ? at(resolvedAt) : "",
  });
}
