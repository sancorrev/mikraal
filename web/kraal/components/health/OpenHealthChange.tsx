"use client";

import { useState } from "react";
import { health } from "@/lib/health";
import { LIMITS } from "@/lib/health/adjustment";
import { blockChange, blocksOf, type BlockId } from "@/lib/health/blocks";
import { blockName, readBlock } from "@/lib/health/describe";
import type { HealthContent, OpenedChange } from "@/lib/health/types";
import { Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { ProblemText } from "../ProblemText";
import { ComparisonTable } from "../review/ComparisonTable";
import { DetailLayout } from "../review/DetailLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewActions } from "../review/ReviewActions";
import { useAnswers } from "../review/use-answers";
import { Section } from "../Section";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { AdjustHealthDialog } from "./AdjustHealthDialog";
import { BlockValue } from "./BlockValue";
import { HealthSheet } from "./HealthSheet";

interface OpenHealthChangeProps extends OpenedChange {
  name: { name: string };
  /** Somebody else answered it: what it said is no longer shown. */
  isOver: boolean;
  /** Says it, and whoever holds this knows that it is over. */
  whatHappened: () => Promise<string>;
  onSettled: (text: string) => void;
  /** It is over and nothing that was written is in view any more: it can be forgotten. */
  onLeftOver: () => void;
}

/** What it says, and the answers. */
export function OpenHealthChange({ change, fields, name, isOver, whatHappened, onSettled, onLeftOver }: OpenHealthChangeProps) {
  const t = useTexts();
  const { id, submitted, current } = change;
  const answers = useAnswers({ whatHappened, onSettled });
  const approval = useAction(async () => {
    try {
      await answers.send(() => health.approve(id), t("healthChanges.done.approve", name));
    } catch (problem) {
      if (problem instanceof Overtaken) onLeftOver();
      throw problem;
    }
  });
  const dialog = (answer: "adjust" | "reject") => {
    const { onOpenChange, ...rest } = answers.dialog(answer);
    return {
      ...rest,
      onOpenChange(isOpen: boolean) {
        onOpenChange(isOpen);
        if (!isOpen && isOver) onLeftOver();
      },
    };
  };

  return (
    <>
      {!isOver && (
        <DetailLayout
          state={<p className="text-small text-ink-soft">{t("health.recorded")}</p>}
          actions={
            <div className="flex flex-col gap-3">
              <ProblemText problem={approval.problem} />
              <ReviewActions
                approveLabel={t(current ? "change.approve" : "healthChanges.approveFirst")}
                isBusy={approval.isBusy}
                onApprove={() => void approval.run()}
                onAdjust={() => answers.ask("adjust")}
                onReject={() => answers.ask("reject")}
              />
            </div>
          }
        >
          {current ? (
            <Comparison label={t("healthChanges.of", name)} current={current} submitted={submitted} fields={fields} />
          ) : (
            <Section title={t("healthChanges.first")}>
              <HealthSheet content={submitted} fields={fields} blocks={blocksOf(fields, submitted)} />
            </Section>
          )}
        </DetailLayout>
      )}
      <AdjustHealthDialog
        {...dialog("adjust")}
        title={t("healthChanges.adjust.title", name)}
        submitted={submitted}
        fields={fields}
        onConfirm={(adjustment) => answers.send(() => health.adjust(id, adjustment), t("healthChanges.done.adjust", name))}
      />
      <ReasonDialog
        {...dialog("reject")}
        title={t("healthChanges.reject.title", name)}
        description={t(current ? "healthChanges.reject.textCurrent" : "healthChanges.reject.text")}
        confirmLabel={t("healthChanges.reject")}
        maxLength={LIMITS.message}
        isReadByFamily
        onConfirm={(reason) => answers.send(() => health.reject(id, reason), t("healthChanges.done.reject", name))}
      />
    </>
  );
}

interface ComparisonProps extends Pick<OpenedChange, "fields"> {
  label: string;
  current: HealthContent;
  submitted: HealthContent;
}

/** Only what changes. The rest is said to stay the same, and is shown if somebody wants to read it: it is already here. */
function Comparison({ label, current, submitted, fields }: ComparisonProps) {
  const t = useTexts();
  const [showsRest, setShowsRest] = useState(false);
  const all = blocksOf(fields, current, submitted).map((block) => ({ block, kind: blockChange(current, submitted, block) }));
  const changed = all.filter(({ kind }) => kind !== "same");
  const rest = all.filter(({ kind }) => kind === "same").map(({ block }) => block);
  const value = (content: HealthContent, block: BlockId) => <BlockValue block={readBlock(t, content, block, fields)} />;
  return (
    <>
      <ComparisonTable
        label={label}
        rows={changed.map(({ block, kind }) => ({
          id: block,
          label: blockName(t, block, fields),
          kind,
          current: value(current, block),
          proposed: value(submitted, block),
        }))}
      />
      {rest.length > 0 && (
        <div className="flex flex-col items-start gap-3">
          <p>{t("healthChanges.rest", { names: rest.map((block) => blockName(t, block, fields)).join(", ") })}</p>
          <Button size="sm" aria-expanded={showsRest} onClick={() => setShowsRest(!showsRest)}>
            {t(showsRest ? "healthChanges.rest.hide" : "healthChanges.rest.show")}
          </Button>
          {showsRest && (
            <div className="w-full">
              <Section title={t("healthChanges.rest.title")}>
                <HealthSheet content={current} fields={fields} blocks={rest} />
              </Section>
            </div>
          )}
        </div>
      )}
    </>
  );
}
