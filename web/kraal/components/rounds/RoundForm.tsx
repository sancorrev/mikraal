"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { rounds } from "@/lib/rounds";
import { changeOf, draftOf, NAME_LENGTH, nextRound, plan, roundGap, type MissingInRound, type RoundDraft } from "@/lib/rounds/draft";
import { roundHref } from "@/lib/rounds/routes";
import type { Round } from "@/lib/rounds/types";
import { useAction } from "@/lib/use-action";
import { uuidv7 } from "@/lib/uuid";
import { FormPanel } from "../FormPanel";
import { useDraft } from "../frame/Drafts";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ProblemText } from "../ProblemText";
import { Section } from "../Section";
import { ShortField } from "../ShortField";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface RoundFormProps {
  /** The one that is changed, or what the new one is taken from. */
  from: { round: Round } | { open: Round; last: Round };
  /** Where to go without doing anything. */
  back: string;
}

/** The dates of a round and its places. Nobody is told: the families know when the renewal is opened. */
export function RoundForm({ from, back }: RoundFormProps) {
  const t = useTexts();
  const router = useRouter();
  const today = useToday();
  const form = useRef<HTMLFormElement>(null);
  // One for each form: sending it twice, or again after losing the answer, plans one.
  const [newId] = useState(() => uuidv7());
  const isNew = !("round" in from);
  const id = isNew ? newId : from.round.id;
  const [written, setWritten] = useDraft<RoundDraft>(`round:${isNew ? "new" : id}`);
  const [wasKept, setWasKept] = useState(written !== undefined);
  const [missing, setMissing] = useState<MissingInRound>();
  const draft = written ?? (isNew ? nextRound(from.open, from.last) : draftOf(from.round));
  const { capacities } = isNew ? from.open : from.round;

  const change = (part: Partial<RoundDraft>) => {
    setWritten({ ...draft, ...part });
    setMissing(undefined);
  };
  const field = (name: string) => ({ field: name, missing: missing?.field === name ? t(`rounds.form.${missing.gap}`) : undefined });
  const day = (name: "validFrom" | "validTo" | "renewalDeadline") => ({
    ...field(name),
    type: "date" as const,
    isRequired: true,
    value: draft[name],
    onChange: (value: string) => change({ [name]: value }),
  });

  const saving = useAction(async () => {
    const saved = isNew ? await plan(rounds, newId, draft) : await rounds.change(id, changeOf(draft));
    setWritten(undefined);
    // The form is not somewhere to come back to: it is done.
    router.replace(roundHref(saved.id));
  });

  function save() {
    const gap = roundGap(draft, capacities.map(({ section }) => section.id), today);
    setMissing(gap);
    if (gap) form.current?.querySelector<HTMLElement>(`[data-field="${gap.field}"] input`)?.focus();
    else if (!saving.isBusy) void saving.run();
  }

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-6 desktop:gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {wasKept && (
        <Notice
          action={
            <Button
              size="sm"
              onClick={() => {
                setWritten(undefined);
                setWasKept(false);
                form.current?.querySelector<HTMLElement>("input")?.focus();
              }}
            >
              {t("activities.form.discard")}
            </Button>
          }
        >
          <p>{t("activities.form.kept")}</p>
        </Notice>
      )}
      <PageLayout
        actions={
          <>
            <Section level={2} title={t("rounds.form.next")}>
              <p>{t("rounds.form.next.text")}</p>
            </Section>
            <Button type="submit" variant="primary" size="lg" aria-disabled={saving.isBusy}>
              {t(saving.isBusy ? "common.busy" : "rounds.form.save")}
            </Button>
            <Button asChild size="lg">
              <Link href={back}>{t("common.cancel")}</Link>
            </Button>
            <ProblemText problem={saving.problem} />
          </>
        }
      >
        <FormPanel>
          <div className="grid gap-4 tablet:grid-cols-3">
            <ShortField {...field("name")} label={t("rounds.form.name")} isRequired maxLength={NAME_LENGTH} value={draft.name} onChange={(name) => change({ name })} />
            <ShortField {...day("validFrom")} label={t("rounds.form.start")} />
            <ShortField {...day("validTo")} label={t("rounds.form.end")} />
          </div>
          <div className="tablet:max-w-[16rem]">
            <ShortField {...day("renewalDeadline")} label={t("rounds.form.deadline")} help={t("rounds.form.deadline.help")} />
          </div>
        </FormPanel>
        <FormPanel>
          <fieldset className="flex min-w-0 flex-col gap-4">
            <legend className="text-strong">{t("rounds.form.places")}</legend>
            <p className="text-small text-ink-soft">{t(isNew ? "rounds.form.places.now" : "rounds.form.places.help")}</p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-4">
              {capacities.map(({ section }) => (
                <ShortField
                  key={section.id}
                  {...field(section.id)}
                  label={section.name}
                  inputMode="numeric"
                  value={draft.places[section.id] ?? ""}
                  onChange={(places) => change({ places: { ...draft.places, [section.id]: places } })}
                />
              ))}
            </div>
          </fieldset>
        </FormPanel>
      </PageLayout>
    </form>
  );
}
