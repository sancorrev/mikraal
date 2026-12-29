"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { moment } from "@/lib/dates";
import { health } from "@/lib/health";
import type { HealthChange, HealthChangeSummary } from "@/lib/health/types";
import type { Translate } from "@/lib/i18n";
import { useOpening } from "@/lib/use-opening";
import { useFrame } from "../frame/FrameContext";
import { Resolved } from "../requests/Resolved";
import { ReviewHeader } from "../review/ReviewHeader";
import { useTexts, useTextsLocale } from "../Texts";
import { Card } from "../ui/card";
import { ClosedHealth } from "./ClosedHealth";
import { OpenHealthChange } from "./OpenHealthChange";

interface HealthChangeDetailProps {
  /** The one of the list. Missing if it is not in it: it is resolved, or it is not for this person. */
  request: HealthChangeSummary | undefined;
  onSettled: (text: string) => void;
}

/**
 * One change. What it says is not asked for until somebody presses, and never for one that is not in the list: the
 * server would write down an attempt of somebody who only followed an old link.
 */
export function HealthChangeDetail({ request, onSettled }: HealthChangeDetailProps) {
  const t = useTexts();
  // The list is loaded again behind: the one that is open stays, with what is being written about it.
  const [known] = useState(request);
  if (!known) return <Resolved what={t("healthChanges.notWaiting")} onContinue={() => onSettled(t("healthChanges.notWaiting"))} />;
  return <Waiting request={known} onSettled={onSettled} />;
}

function Waiting({ request, onSettled }: { request: HealthChangeSummary; onSettled: (text: string) => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { id, member, submittedAt } = request;
  const { opening, open, close } = useOpening(useCallback((signal: AbortSignal) => health.open(id, signal), [id]));
  const [ending, setEnding] = useState<string>();
  const name = { name: `${member.name} ${member.surnames}` };
  const at = (value: string) => moment(value, timeZone, locale);

  // The button that was pressed is gone: the keyboard goes on from what has opened, which is in its place.
  const content = useRef<HTMLDivElement>(null);
  const isOpen = opening.status === "open";
  useEffect(() => {
    if (isOpen) content.current?.focus({ preventScroll: true });
  }, [isOpen]);

  const resolved = opening.status === "open" && !opening.data.change.canResolve ? outcomeText(t, opening.data.change, at) : ending;
  const showsAnswers = opening.status === "open" && opening.data.change.canResolve;
  return (
    <div className="flex flex-col gap-5">
      <ReviewHeader title={t("healthChanges.of", name)}>
        {[member.section?.name, t("healthChanges.sent", { date: at(submittedAt) })].filter(Boolean).join(" · ")}
      </ReviewHeader>
      {opening.status !== "open" && resolved === undefined && (
        <Card>
          <ClosedHealth
            isMain
            openLabel={t("healthChanges.open")}
            isOpening={opening.status === "opening"}
            problem={opening.status === "failed" ? opening.problem : undefined}
            onOpen={open}
          />
        </Card>
      )}
      {resolved !== undefined && (
        <div role="status">
          <Resolved what={resolved} onContinue={() => onSettled(resolved)} />
        </div>
      )}
      {showsAnswers && (
        <div ref={content} tabIndex={-1} className="flex flex-col gap-5 rounded-card">
          <OpenHealthChange
            {...opening.data}
            name={name}
            isOver={ending !== undefined}
            whatHappened={async () => {
              const now = await whatHappened(t, request);
              setEnding(now);
              return now;
            }}
            onSettled={onSettled}
            onLeftOver={close}
          />
        </div>
      )}
    </div>
  );
}

/**
 * What became of a request somebody else answered. Asking for it again would be another opening, so only the list is
 * looked at: it says whether the family has sent another one in its place.
 */
async function whatHappened(t: Translate, { id, member }: HealthChangeSummary): Promise<string> {
  const waiting = await health.inbox(new AbortController().signal);
  const isReplaced = waiting.some((one) => one.member.id === member.id && one.id !== id);
  return t(isReplaced ? "healthChanges.outcome.replaced" : "healthChanges.outcome.gone");
}

/** Somebody answered it between the list and the opening: that answer does say who. */
function outcomeText(t: Translate, { status, resolvedAt, resolvedBy }: HealthChange, at: (value: string) => string): string {
  if (status === "submitted" || status === "withdrawn") return t("healthChanges.outcome.withdrawn");
  return t(`healthChanges.outcome.${status}`, {
    person: resolvedBy ? `${resolvedBy.name} ${resolvedBy.surnames}` : t("dataChanges.someone"),
    date: resolvedAt ? at(resolvedAt) : "",
  });
}
