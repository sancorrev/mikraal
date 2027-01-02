"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { daysBetween, shortDay } from "@/lib/activities/days";
import { EVERY, inUse } from "@/lib/choices";
import { members as countMembers, people } from "@/lib/counts";
import type { Translate } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { countOf, everybody, followed, isUnfinished, lastThing, renewalStatus, RENEWAL_STATUSES, statusLabel, type Followed } from "@/lib/rounds/describe";
import type { RenewalStatus, ReminderResult, Round, Tracking } from "@/lib/rounds/types";
import { isNamed } from "@/lib/roster/search";
import type { Selection } from "@/lib/selection";
import { ChoiceFilter } from "../ChoiceFilter";
import { DataTable } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { FigurePanel } from "../FigurePanel";
import { FilterSelect } from "../FilterSelect";
import { useFrame } from "../frame/FrameContext";
import { useToday } from "../frame/use-today";
import { Meter } from "../Meter";
import { PageLayout } from "../PageLayout";
import { Figure, Strip } from "../payments/MoneyStrip";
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
import { ExtendDeadline } from "./ExtendDeadline";
import { RemindRenewal } from "./RemindRenewal";

interface TrackingViewProps {
  round: Round;
  tracking: Tracking;
  onChanged: () => void;
}

const nameOf = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;

/** How the renewal goes: who has answered, who is missing and who does not go on. */
export function TrackingView({ round, tracking, onChanged }: TrackingViewProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const [asking, setAsking] = useState<"remind" | "extend" | readonly Followed[]>();
  const [done, setDone] = useState<string>();
  const [status, setStatus] = useState<RenewalStatus | typeof EVERY>(EVERY);
  const { totals, renewalDeadline: deadline, remindableAccounts = 0 } = tracking;
  const total = everybody(totals);
  const counts = countOf(totals);
  const left = daysBetween(today, deadline);
  const isOver = left < 0;
  const canExtend = deadline < round.validTo;
  const isAnybodyMissing = counts.pending + counts.in_progress > 0;

  const stop = () => setAsking(undefined);
  const finish = (text: string) => {
    stop();
    setDone(text);
    onChanged();
  };
  const leave = () => {
    stop();
    onChanged();
  };
  const figure = (one: RenewalStatus, note: string, asks = false) => (
    <Figure label={t(statusLabel(one))} value={String(counts[one])} note={note} asks={asks} onSelect={() => setStatus(one)} />
  );
  const share = (count: number) => new Intl.NumberFormat(locale, { style: "percent" }).format(total ? count / total : 0);

  return (
    <>
      <PageLayout
        summary={
          <>
            <FigurePanel figure={t("renewal.figure", { renewed: counts.completed, total })} text={t(counts.completed === 1 ? "renewal.have.one" : "renewal.have.many")} />
            <Section level={2} title={t("renewal.term")}>
              <p>{deadlineText(t, shortDay(deadline, locale), left)}</p>
              {!isOver && remindableAccounts > 0 && (
                <Button variant="primary" size="lg" onClick={() => setAsking("remind")}>
                  {t("renewal.remind.button", { people: people(t, remindableAccounts) })}
                </Button>
              )}
              {!isOver && isAnybodyMissing && remindableAccounts === 0 && <p>{t("renewal.remind.nobody")}</p>}
              {canExtend && (
                <Button size="lg" onClick={() => setAsking("extend")}>
                  {t("renewal.extend")}
                </Button>
              )}
            </Section>
          </>
        }
        actions={
          <Section level={2} title={t("renewal.bySection")}>
            <ul className="flex flex-col gap-3">
              {tracking.sections.map(({ section, counts: of }) => (
                <li key={section.id} className="flex flex-col gap-1">
                  <span className="flex justify-between gap-3">
                    <span>{section.name}</span>
                    <span className="text-small text-ink-soft tabular-nums">{t("renewal.figure", { renewed: of.renewed, total: everybody(of) })}</span>
                  </span>
                  <Meter value={of.renewed} max={everybody(of)} tone="settled" />
                </li>
              ))}
            </ul>
          </Section>
        }
      >
        <DoneNotice text={done} />
        <Strip>
          {figure("not_continuing", t(counts.not_continuing > 0 ? "renewal.leaving.toHandle" : "renewal.leaving.none"), counts.not_continuing > 0)}
          {figure("pending", share(counts.pending))}
          {figure("in_progress", share(counts.in_progress))}
          {figure("completed", share(counts.completed))}
        </Strip>
        <Followers
          tracking={tracking}
          status={status}
          onStatus={setStatus}
          // Once it is over, it is extended first.
          onRemind={isOver ? undefined : setAsking}
        />
      </PageLayout>
      <ReviewDialog isOpen={asking === "extend"} onOpenChange={stop}>
        <ExtendDeadline round={round} deadline={deadline} onDone={finish} onOvertaken={leave} />
      </ReviewDialog>
      <ReviewDialog isOpen={asking !== undefined && asking !== "extend"} onOpenChange={stop}>
        <RemindRenewal
          roundId={round.id}
          recipients={remindableAccounts}
          chosen={typeof asking === "object" ? asking : undefined}
          onDone={(result) => finish(reminderText(t, result))}
          onOvertaken={leave}
        />
      </ReviewDialog>
    </>
  );
}

function deadlineText(t: Translate, date: string, left: number): string {
  if (left < 0) return t("renewal.term.over", { date });
  if (left === 0) return t("renewal.term.today");
  return t(left === 1 ? "renewal.term.one" : "renewal.term.many", { date, days: left });
}

const reminderText = (t: Translate, { reminded, alreadyRemindedToday: already }: ReminderResult) =>
  [reminded > 0 ? t("renewal.remind.done", { people: people(t, reminded) }) : t("renewal.remind.done.none"), ...(already > 0 ? [t("renewal.remind.already", { people: people(t, already) })] : [])].join(" ");

interface FollowersProps {
  tracking: Tracking;
  status: RenewalStatus | typeof EVERY;
  onStatus: (status: RenewalStatus | typeof EVERY) => void;
  onRemind?: (members: readonly Followed[]) => void;
}

function Followers({ tracking, status, onStatus, onRemind }: FollowersProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [written, setWritten] = useState("");
  const [section, setSection] = useState(EVERY);
  const [selected, setSelected] = useState<Selection>(new Set());
  const all = followed(tracking);
  const counts = countOf(tracking.totals);
  const sections = tracking.sections.map((one) => one.section);
  const chosen = inUse(section, sections);
  const shown = all.filter((one) => (status === EVERY || one.status === status) && (chosen === EVERY || one.to.id === chosen) && isNamed(one, written));
  const last = (one: Followed) => lastThing(t, one, timeZone, locale);
  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      <Toolbar>
        <SearchField label={t("roster.search")} value={written} onChange={setWritten} className="compact:w-[15rem]" />
        <FilterSelect
          label={t("renewal.how")}
          options={[
            { id: EVERY, label: t("renewal.everybody"), count: all.length },
            ...RENEWAL_STATUSES.filter((one) => one !== "withdrawn" || counts.withdrawn > 0).map((one) => ({ id: one, label: t(statusLabel(one)), count: counts[one] })),
          ]}
          value={status}
          every={EVERY}
          onChange={onStatus}
        />
        <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
      </Toolbar>
      <p role="status" className="sr-only">{countMembers(t, shown.length)}</p>
      <DataTable
        label={t("renewal.list")}
        rows={shown}
        rowId={({ id }) => id}
        rowName={nameOf}
        rowHref={({ id }) => `${ROUTES.roster}/${id}`}
        footer={countMembers(t, shown.length)}
        empty={
          <Card>
            <StateMessage icon={Search} title={t("rounds.none.found")} text={t("rounds.none.found.text")} />
          </Card>
        }
        selection={
          onRemind && {
            selected,
            onChange: setSelected,
            countLabel: (count) => t(count === 1 ? "roster.selected.one" : "roster.selected.many", { count }),
            actions: (ids, main) => {
              const members = shown.filter(({ id }) => ids.includes(id));
              const canRemind = members.some(isUnfinished);
              return (
                <Button size="sm" variant={main} aria-disabled={!canRemind} onClick={() => canRemind && onRemind(members)}>
                  {t("renewal.remind.chosen")}
                </Button>
              );
            },
          }
        }
        columns={[
          { id: "member", header: t("roster.member"), width: 13, cell: (one) => <span className="text-strong">{nameOf(one)}</span> },
          { id: "to", header: t("rounds.in", { round: tracking.roundName }), width: 7, cell: ({ to }) => to.name },
          { id: "status", header: t("renewal.how"), width: 9, cell: (one) => <StatusChip {...renewalStatus(t, one)} /> },
          { id: "last", header: t("renewal.last"), width: 11, cell: (one) => <span className="text-ink-soft">{last(one)}</span> },
        ]}
        inBrief={(one) => ({ lead: <Avatar name={nameOf(one)} />, aside: one.to.name, details: [{ text: last(one) }], statuses: [renewalStatus(t, one)] })}
      />
    </div>
  );
}
