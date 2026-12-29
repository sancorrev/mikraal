"use client";

import { Info } from "lucide-react";
import { Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { ProblemText } from "../ProblemText";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { DialogClose, DialogDescription, DialogFooter, DialogTitle } from "../ui/dialog";

interface DecisionFormProps {
  title: string;
  description: string;
  /** Verb and object: «Rechazar cambio». */
  confirmLabel: string;
  /** Sends it. Nothing is returned when something is missing: the fields already say it. */
  onConfirm: () => Promise<void> | undefined;
  onDone: () => void;
  /** Somebody else got there first, and whoever was deciding has read what happened. */
  onOvertaken?: (what: string) => void;
  /** The fields. They stay as they are if it fails. */
  children?: React.ReactNode;
}

/** What every decision shares: it is sent once, and if it fails or is no longer needed, what was written stays. */
export function DecisionForm({ title, description, confirmLabel, onConfirm, onDone, onOvertaken, children }: DecisionFormProps) {
  const t = useTexts();
  const { isBusy, problem, run } = useAction(async () => {
    const sent = onConfirm();
    if (!sent) return;
    await sent;
    onDone();
  });
  const overtaken = problem instanceof Overtaken ? problem.what : undefined;
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (overtaken === undefined) void run();
      }}
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      {children}
      {overtaken === undefined ? (
        <ProblemText problem={problem} />
      ) : (
        <p role="alert" className="flex items-start gap-3 rounded-card bg-brand-soft p-4">
          <Info aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {overtaken}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button size="lg">{t(overtaken === undefined ? "common.cancel" : "common.close")}</Button>
        </DialogClose>
        {overtaken === undefined ? (
          <Button type="submit" variant="primary" size="lg" aria-disabled={isBusy}>
            {isBusy ? t("common.busy") : confirmLabel}
          </Button>
        ) : (
          onOvertaken && (
            <Button variant="primary" size="lg" onClick={() => onOvertaken(overtaken)}>
              {t("review.continue")}
            </Button>
          )
        )}
      </DialogFooter>
    </form>
  );
}
