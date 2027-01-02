"use client";

import { Search, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { members as countMembers } from "@/lib/counts";
import { fullDate } from "@/lib/dates";
import { rounds } from "@/lib/rounds";
import { canStay, changesSection, placeInWords, placeStatus } from "@/lib/rounds/describe";
import { roundDatesHref } from "@/lib/rounds/routes";
import type { Preview, PreviewMember, Round } from "@/lib/rounds/types";
import { isNamed } from "@/lib/roster/search";
import type { Selection } from "@/lib/selection";
import { useAction } from "@/lib/use-action";
import { ChoiceFilter } from "../ChoiceFilter";
import { DataTable, type Column } from "../DataTable";
import { Facts } from "../Facts";
import { FigurePanel } from "../FigurePanel";
import { FilterSelect } from "../FilterSelect";
import { useFrame } from "../frame/FrameContext";
import { Meter } from "../Meter";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ProblemText } from "../ProblemText";
import { ReviewDialog } from "../review/ReviewDialog";
import { SearchField } from "../SearchField";
import { Section } from "../Section";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { CancelRound } from "./CancelRound";
import { OpenRenewal } from "./OpenRenewal";

interface RoundPreviewProps {
  round: Round;
  preview: Preview;
  isOpening: boolean;
  onOpeningChange: (isOpening: boolean) => void;
  onChanged: () => void;
}

const nameOf = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;

/** Who changes section and how each one ends up, before any family knows. */
export function RoundPreview({ round, preview, isOpening, onOpeningChange, onChanged }: RoundPreviewProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [isCancelling, setIsCancelling] = useState(false);
  const day = (one: string) => fullDate(one, timeZone, locale);
  return (
    <>
      <PageLayout
        summary={
          <>
            <FigurePanel figure={String(preview.renewingMembers)} text={t(preview.families === 1 ? "rounds.renewing.one" : "rounds.renewing.many", { families: preview.families })} />
            <Section level={2} title={t("rounds.sections")}>
              <ul className="flex flex-col gap-3">
                {preview.sections.map(({ section, capacity, expected, overCapacity }) => (
                  <li key={section.id} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-3">
                      <span>{section.name}</span>
                      <span className="text-small tabular-nums">{capacity === undefined ? t("rounds.places.noCap", { count: expected }) : t("rounds.places.of", { count: expected, capacity })}</span>
                    </span>
                    {capacity !== undefined && <Meter value={expected} max={capacity} />}
                    {capacity !== undefined && overCapacity && <StatusChip kind="action" label={t("rounds.places.over", { count: expected - capacity })} className="self-start" />}
                  </li>
                ))}
              </ul>
            </Section>
          </>
        }
        actions={
          <Section level={2} title={t("rounds.dates")}>
            <Facts
              size="lines"
              facts={[
                { label: t("rounds.round"), value: t("rounds.dates.span", { from: day(round.validFrom), to: day(round.validTo) }) },
                ...(round.renewalDeadline ? [{ label: t("rounds.dates.renew"), value: t("rounds.dates.until", { date: day(round.renewalDeadline) }) }] : []),
              ]}
            />
            <Button asChild>
              <Link href={roundDatesHref(round.id)}>{t("rounds.dates.change")}</Link>
            </Button>
            <Button onClick={() => setIsCancelling(true)}>{t("rounds.cancel")}</Button>
          </Section>
        }
      >
        <Notice>
          <p>{t("rounds.nobodyKnows")}</p>
        </Notice>
        <Moves round={round} all={preview.members} onChanged={onChanged} />
      </PageLayout>
      <ReviewDialog isOpen={isOpening} onOpenChange={onOpeningChange}>
        <OpenRenewal
          round={round}
          preview={preview}
          onDone={() => {
            onOpeningChange(false);
            onChanged();
          }}
        />
      </ReviewDialog>
      <ReviewDialog isOpen={isCancelling} onOpenChange={setIsCancelling}>
        <CancelRound
          round={round}
          onOvertaken={() => {
            setIsCancelling(false);
            onChanged();
          }}
        />
      </ReviewDialog>
    </>
  );
}

const SHOWN = [EVERY, "changes"] as const;

function Moves({ round, all, onChanged }: { round: Round; all: readonly PreviewMember[]; onChanged: () => void }) {
  const t = useTexts();
  const [written, setWritten] = useState("");
  const [show, setShow] = useState<(typeof SHOWN)[number]>("changes");
  const [section, setSection] = useState(EVERY);
  const [selected, setSelected] = useState<Selection>(new Set());
  const [done, setDone] = useState<string>();
  const sections = choicesOf(all.map(({ from }) => from));
  const chosen = inUse(section, sections);
  const changing = all.filter(changesSection).length;
  const shown = all.filter((one) => (show === EVERY || changesSection(one)) && (chosen === EVERY || one.from?.id === chosen) && isNamed(one, written));

  // One by one, as the server takes them. If one fails, those before it are done, and that is what is seen.
  const staying = useAction(async (members: readonly PreviewMember[], stays: boolean) => {
    try {
      for (const { id } of members) await rounds.setStay(round.id, id, stays);
      setSelected(new Set());
      setDone(t(stays ? "rounds.stay.done" : "rounds.stay.undone", { members: countMembers(t, members.length) }));
    } finally {
      onChanged();
    }
  });
  const set = (members: readonly PreviewMember[], stays: boolean) => members.length > 0 && !staying.isBusy && void staying.run(members, stays);

  if (all.length === 0) {
    return (
      <Card>
        <StateMessage icon={UsersRound} title={t("rounds.nobody.title")} text={t("rounds.nobody.text")} />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      <Toolbar>
        <SearchField label={t("roster.search")} value={written} onChange={setWritten} className="compact:w-[15rem]" />
        <FilterSelect
          label={t("comms.see")}
          options={SHOWN.map((id) => ({ id, label: t(`rounds.show.${id}`), count: id === EVERY ? all.length : changing }))}
          value={show}
          every={EVERY}
          onChange={setShow}
        />
        <ChoiceFilter label={t("rounds.section.now")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
      </Toolbar>
      <p role="status" className="sr-only">{countMembers(t, shown.length)}</p>
      <ProblemText problem={staying.problem} />
      <DataTable
        label={t("rounds.moves")}
        rows={shown}
        columns={columns(t, round.name)}
        rowId={({ id }) => id}
        rowName={nameOf}
        footer={t("rounds.footer", { changing, same: all.length - changing })}
        empty={
          <Card>
            <StateMessage icon={Search} title={t("rounds.none.found")} text={t("rounds.none.found.text")} />
          </Card>
        }
        selection={{
          selected,
          onChange: (next) => {
            setSelected(next);
            setDone(undefined);
          },
          countLabel: (count) => t(count === 1 ? "roster.selected.one" : "roster.selected.many", { count }),
          done: done ? { text: done, onClose: () => setDone(undefined) } : undefined,
          actions: (ids, main) => {
            const members = shown.filter(({ id }) => ids.includes(id));
            const [toStay, toMove] = [members.filter(canStay), members.filter(({ stays }) => stays)];
            return (
              <>
                {(toStay.length > 0 || toMove.length === 0) && (
                  <Button size="sm" variant={main} aria-disabled={toStay.length === 0 || staying.isBusy} onClick={() => set(toStay, true)}>
                    {t("rounds.stay")}
                  </Button>
                )}
                {toMove.length > 0 && (
                  <Button size="sm" variant={toStay.length > 0 ? undefined : main} aria-disabled={staying.isBusy} onClick={() => set(toMove, false)}>
                    {t("rounds.stay.undo")}
                  </Button>
                )}
              </>
            );
          },
        }}
        inBrief={(one) => ({
          lead: <Avatar name={nameOf(one)} />,
          aside: t("rounds.age", { age: one.roundAge }),
          details: [{ text: placeInWords(t, one) }],
          statuses: one.stays || !one.to ? [placeStatus(t, one)] : [],
        })}
      />
    </div>
  );
}

const columns = (t: ReturnType<typeof useTexts>, name: string): Column<PreviewMember>[] => [
  { id: "member", header: t("roster.member"), width: 13, cell: (one) => <span className="text-strong">{nameOf(one)}</span> },
  { id: "age", header: t("rounds.roundAge"), width: 6.5, cell: ({ roundAge }) => roundAge },
  { id: "from", header: t("rounds.now"), width: 6, cell: ({ from }) => from?.name ?? <span className="text-ink-soft">{t("roster.noSection")}</span> },
  { id: "to", header: t("rounds.in", { round: name }), width: 7, cell: ({ to }) => to?.name ?? <span className="text-ink-soft">{t("rounds.move.out")}</span> },
  { id: "what", header: t("rounds.what"), width: 12, cell: (one) => <StatusChip {...placeStatus(t, one)} /> },
];
