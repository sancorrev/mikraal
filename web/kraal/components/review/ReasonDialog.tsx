"use client";

import { CircleAlert } from "lucide-react";
import { useId, useRef, useState } from "react";
import { errorKey } from "@/lib/i18n";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../ui/dialog";
import { Field, FieldLabel } from "../ui/field";
import { Textarea } from "../ui/textarea";

interface ReasonDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** «Rechazar el cambio de Lucía». */
  title: string;
  description: string;
  /** Verb and object: «Rechazar cambio». */
  confirmLabel: string;
  /** The family will read it: it is said next to the field. */
  isReadByFamily: boolean;
  /** Limits of the contract's field. */
  minLength?: number;
  maxLength?: number;
  /** If it fails, the dialog stays open with what was written. */
  onConfirm: (reason: string) => Promise<void>;
}

/** Asks for a reason that cannot be left out. */
export function ReasonDialog({ isOpen, onOpenChange, ...form }: ReasonDialogProps) {
  const returnTo = useRef<(Element | null | undefined)[]>([]);
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {/* Its content is mounted each time: it never opens with the reason of another one. */}
      <DialogContent
        onOpenAutoFocus={() => {
          const opener = document.activeElement;
          returnTo.current = [opener, opener?.closest('[tabindex="-1"]')];
        }}
        onCloseAutoFocus={() => {
          // Back to the button that opened it. If it went away with what was resolved, to what was around it:
          // in the tray, the detail that has just opened.
          const target = returnTo.current.find((element) => element?.isConnected);
          if (target instanceof HTMLElement) target.focus();
        }}
      >
        <ReasonForm {...form} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

type ReasonFormProps = Omit<ReasonDialogProps, "isOpen" | "onOpenChange"> & { onDone: () => void };

function ReasonForm({
  title,
  description,
  confirmLabel,
  isReadByFamily,
  minLength = 1,
  maxLength = 1000,
  onConfirm,
  onDone,
}: ReasonFormProps) {
  const t = useTexts();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState("");
  const [isMissing, setIsMissing] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    const written = reason.trim();
    if (written.length < minLength) {
      setIsMissing(true);
      field.current?.focus();
      return;
    }
    setIsBusy(true);
    setProblem(undefined);
    try {
      await onConfirm(written);
      onDone();
    } catch (error) {
      setProblem(error);
      setIsBusy(false);
    }
  }

  const described = [isMissing && `${id}-missing`, isReadByFamily && `${id}-audience`, `${id}-count`];
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      <div className="flex flex-col gap-2">
        <Field>
          <FieldLabel htmlFor={id}>{t("reason.label")}</FieldLabel>
          <Textarea
            ref={field}
            id={id}
            rows={4}
            required
            maxLength={maxLength}
            value={reason}
            aria-invalid={isMissing}
            aria-describedby={described.filter(Boolean).join(" ")}
            onChange={(event) => {
              setReason(event.target.value);
              setIsMissing(false);
            }}
          />
        </Field>
        {isMissing && (
          <p id={`${id}-missing`} role="alert" className="flex items-center gap-2 text-small">
            <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
            {t("reason.missing")}
          </p>
        )}
        {isReadByFamily && (
          <p id={`${id}-audience`} className="text-small">
            {t("reason.familyReads")}
          </p>
        )}
        <p id={`${id}-count`} className="text-small text-ink-soft tabular-nums">
          {t("reason.count", { count: reason.length, max: maxLength })}
        </p>
      </div>
      {problem !== undefined && (
        <p role="alert" className="flex items-center gap-2">
          <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {t(errorKey(problem))}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button size="lg">{t("common.cancel")}</Button>
        </DialogClose>
        <Button type="submit" variant="primary" size="lg" aria-disabled={isBusy}>
          {isBusy ? t("common.busy") : confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
