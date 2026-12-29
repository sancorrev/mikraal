"use client";

import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";
import { choicesOf, type Choice } from "@/lib/choices";
import { fullDate, todayIn, yearAfter } from "@/lib/dates";
import { ROUTES } from "@/lib/navigation/routes";
import { periods } from "@/lib/periods";
import { EMPTY_DRAFT, FIELD_OF, MESSAGE_LENGTH, periodGap, periodOf, type PeriodDraft, type PeriodGap } from "@/lib/periods/draft";
import { periodHref, PERIODS } from "@/lib/periods/routes";
import { roster } from "@/lib/roster";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { FormPanel } from "../FormPanel";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Missing } from "../Missing";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { SectionsField } from "../SectionsField";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { FamilyPreview } from "./FamilyPreview";

/**
 * Asking the families to review their data. The list of reviews is asked for first: whoever cannot see it cannot ask for
 * one, and it is better to know before writing. The sections are those of the roster: with nobody in it, nobody to ask.
 */
export function NewPeriodPage() {
  const t = useTexts();
  const [sections, reload] = useResource(
    useCallback(async (signal: AbortSignal) => {
      const [members] = await Promise.all([roster.members(signal), periods.list(signal)]);
      return choicesOf(members.map(({ section }) => section));
    }, []),
  );
  return (
    <KraalPage
      title={t("periods.new")}
      trail={[{ label: t("nav.roster"), href: ROUTES.roster }, { label: t("periods.title"), href: PERIODS }]}
    >
      <ResourceView resource={sections} onRetry={reload}>
        {(choices) => <PeriodForm sections={choices} />}
      </ResourceView>
    </KraalPage>
  );
}

function PeriodForm({ sections }: { sections: readonly Choice[] }) {
  const t = useTexts();
  const { timeZone } = useFrame().workspace.group;
  const router = useRouter();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  // One for each form: sending it twice, or again after losing the answer, asks for one review.
  const [periodId] = useState(() => uuidv7());
  const [draft, setDraft] = useState<PeriodDraft>(EMPTY_DRAFT);
  const [gap, setGap] = useState<PeriodGap>();
  const [isConfirming, setIsConfirming] = useState(false);
  const today = todayIn(timeZone);
  const change = (part: Partial<PeriodDraft>) => {
    setDraft((before) => ({ ...before, ...part }));
    setGap(undefined);
  };
  const missingIn = (field: string) => (gap && FIELD_OF[gap] === field ? t(`periods.form.${gap}`) : undefined);

  function review() {
    const missing = periodGap(draft, todayIn(timeZone));
    setGap(missing);
    if (!missing) setIsConfirming(true);
    else form.current?.querySelector<HTMLElement>(`[data-field="${FIELD_OF[missing]}"] :is(input, textarea, button[role=checkbox])`)?.focus();
  }

  return (
    <div className="grid items-start gap-6 desktop:grid-cols-2 desktop:gap-4">
      <form
        ref={form}
        noValidate
        className="min-w-0"
        onSubmit={(event) => {
          event.preventDefault();
          review();
        }}
      >
        <FormPanel>
          <SectionsField
            label={t("periods.form.who")}
            sections={sections}
            isForAll={draft.isForAll}
            sectionIds={draft.sectionIds}
            missing={missingIn("sections")}
            onChange={change}
          />
          <div data-field="deadline" className="flex flex-col gap-2">
            <Field>
              <FieldLabel htmlFor={`${id}-deadline`}>{t("periods.form.deadline")}</FieldLabel>
              <Input
                id={`${id}-deadline`}
                type="date"
                required
                min={today}
                max={yearAfter(today)}
                value={draft.deadline}
                aria-invalid={missingIn("deadline") ? true : undefined}
                aria-describedby={missingIn("deadline") && `${id}-deadline-gap`}
                onChange={(event) => change({ deadline: event.target.value })}
              />
            </Field>
            <Missing id={`${id}-deadline-gap`} text={missingIn("deadline")} />
          </div>
          <div data-field="message">
            <MessageField
              label={t("periods.form.message")}
              audience={t("periods.form.message.where")}
              value={draft.message}
              maxLength={MESSAGE_LENGTH}
              isRequired
              missing={missingIn("message")}
              onChange={(message) => change({ message })}
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="tablet:self-start">
            {t("periods.form.send")}
          </Button>
        </FormPanel>
      </form>
      <FamilyPreview deadline={draft.deadline} message={draft.message} />
      <ReviewDialog isOpen={isConfirming} onOpenChange={setIsConfirming}>
        <Confirmation
          draft={draft}
          sections={sections}
          onConfirm={async () => void (await periods.open(periodOf(periodId, draft)))}
          // The form is not somewhere to come back to: it is done.
          onDone={() => router.replace(periodHref(periodId))}
        />
      </ReviewDialog>
    </div>
  );
}

interface ConfirmationProps {
  draft: PeriodDraft;
  sections: readonly Choice[];
  onConfirm: () => Promise<void>;
  onDone: () => void;
}

/** It reaches many people at once and cannot be taken back: it is said before. */
function Confirmation({ draft, sections, ...form }: ConfirmationProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const names = sections.filter(({ id }) => draft.sectionIds.has(id)).map(({ name }) => name);
  return (
    <DecisionForm
      {...form}
      title={t("periods.form.confirm.title")}
      description={t(draft.isForAll ? "periods.form.confirm.all" : "periods.form.confirm.some", {
        date: fullDate(draft.deadline, timeZone, locale),
        sections: names.join(", "),
      })}
      confirmLabel={t("periods.form.send")}
    >
      <p>{t("periods.form.confirm.late")}</p>
    </DecisionForm>
  );
}
