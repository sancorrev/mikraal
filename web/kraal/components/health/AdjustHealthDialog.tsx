"use client";

import { CircleAlert, Pencil } from "lucide-react";
import { useId, useRef, useState } from "react";
import { adjustmentGap, adjustmentOf, LIMITS, startingContent, type AdjustmentGap } from "@/lib/health/adjustment";
import { blocksOf, type BlockId } from "@/lib/health/blocks";
import { blockName, readBlock } from "@/lib/health/describe";
import type { HealthAdjustment, HealthContent, HealthField } from "@/lib/health/types";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { BlockEditor } from "./BlockEditor";
import { BlockValue } from "./BlockValue";

interface AdjustHealthDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  submitted: HealthContent;
  fields: readonly HealthField[];
  onConfirm: (adjustment: HealthAdjustment) => Promise<void>;
  onOvertaken: (what: string) => void;
}

/** Approves with corrections, block by block. The family sees what has been changed, and that is said here. */
export function AdjustHealthDialog({ isOpen, onOpenChange, ...form }: AdjustHealthDialogProps) {
  return (
    <ReviewDialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <AdjustForm {...form} onDone={() => onOpenChange(false)} />
    </ReviewDialog>
  );
}

type AdjustFormProps = Omit<AdjustHealthDialogProps, "isOpen" | "onOpenChange"> & { onDone: () => void };

function AdjustForm({ submitted, fields, onConfirm, ...form }: AdjustFormProps) {
  const t = useTexts();
  const id = useId();
  const [draft, setDraft] = useState(() => startingContent(submitted, fields));
  const [familyMessage, setFamilyMessage] = useState("");
  const [gap, setGap] = useState<AdjustmentGap>();
  const hasOldAnswers = startingContent(submitted, fields).extraFields?.length !== submitted.extraFields?.length;

  function confirm() {
    const missing = adjustmentGap(submitted, draft, fields);
    setGap(missing);
    return missing ? undefined : onConfirm(adjustmentOf(submitted, draft, fields, familyMessage));
  }

  return (
    <DecisionForm {...form} description={t("healthChanges.adjust.text")} confirmLabel={t("change.adjust")} onConfirm={confirm}>
      {hasOldAnswers && <p>{t("healthChanges.adjust.oldQuestions")}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {blocksOf(fields).map((block) => (
          <EditableBlock
            key={block}
            block={block}
            content={draft}
            fields={fields}
            gap={gap?.kind !== "no-change" && gap?.block === block ? t(`healthChanges.adjust.${gap.kind}`) : undefined}
            onChange={(next) => {
              setDraft(next);
              setGap(undefined);
            }}
          />
        ))}
      </ul>
      <MessageField
        label={t("healthChanges.adjust.message")}
        audience={t("reason.familyReads")}
        value={familyMessage}
        maxLength={LIMITS.message}
        onChange={setFamilyMessage}
      />
      {gap?.kind === "no-change" && <Gap id={`${id}-gap`} text={t("healthChanges.adjust.no-change")} />}
    </DecisionForm>
  );
}

interface EditableBlockProps {
  block: BlockId;
  content: HealthContent;
  fields: readonly HealthField[];
  /** What is missing in it. */
  gap: string | undefined;
  onChange: (content: HealthContent) => void;
}

/** A block as it is read, until somebody wants to correct it. */
function EditableBlock({ block, content, fields, gap, onChange }: EditableBlockProps) {
  const t = useTexts();
  const id = useId();
  const editor = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const label = blockName(t, block, fields);
  return (
    <li aria-labelledby={id} className="flex flex-col gap-3 py-4 compact:gap-2 compact:py-3">
      <p id={id} className="text-strong">{label}</p>
      {isEditing ? (
        <div ref={editor} className="flex flex-col gap-3">
          <BlockEditor block={block} label={label} content={content} fields={fields} gapId={gap && `${id}-gap`} onChange={onChange} />
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <BlockValue block={readBlock(t, content, block, fields)} />
          <Button
            size="sm"
            onClick={() => {
              setIsEditing(true);
              // The button goes away: the keyboard stays in what it has opened.
              requestAnimationFrame(() => editor.current?.querySelector<HTMLElement>("button, input, textarea")?.focus());
            }}
          >
            <Pencil aria-hidden="true" strokeWidth={1.75} className="size-icon-md compact:size-icon-sm" />
            {t("healthChanges.adjust.correct", { block: label })}
          </Button>
        </div>
      )}
      {gap && <Gap id={`${id}-gap`} text={gap} />}
    </li>
  );
}

function Gap({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} role="alert" className="flex items-center gap-2">
      <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
      {text}
    </p>
  );
}
