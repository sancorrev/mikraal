"use client";

import { Search, UsersRound } from "lucide-react";
import { useState } from "react";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import type { MessageKey } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { periods } from "@/lib/periods";
import { NEW_PERIOD } from "@/lib/periods/routes";
import { roster } from "@/lib/roster";
import { appAccess, type AppAccess } from "@/lib/roster/app-access";
import { canAsk } from "@/lib/roster/asking";
import { isNamed } from "@/lib/roster/search";
import type { RosterMember } from "@/lib/roster/types";
import type { Selection } from "@/lib/selection";
import { useResource } from "@/lib/use-resource";
import { ChoiceFilter } from "../ChoiceFilter";
import { DataTable, type Column } from "../DataTable";
import { FilterToggle } from "../FilterToggle";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { CurrentPeriod } from "../periods/CurrentPeriod";
import { RoundStrip } from "../rounds/RoundStrip";
import { SearchField } from "../SearchField";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip, type StatusKind } from "../StatusChip";
import { useTexts } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Card } from "../ui/card";
import { AskDocument } from "./AskDocument";
import { memberInBrief } from "./in-brief";

/** Everybody this person can see, to find somebody and open their record. */
export function RosterPage() {
  const t = useTexts();
  const [members, reload] = useResource(roster.members);
  // Whoever is refused the list does not manage the reviews: nothing is said of them.
  const [reviews] = useResource(periods.list);
  const canReview = reviews.status === "ready";
  return (
    <KraalPage title={t("nav.roster")} action={canReview ? { label: t("periods.new"), href: NEW_PERIOD } : undefined}>
      <RoundStrip />
      {canReview && <CurrentPeriod all={reviews.data} />}
      <ResourceView
        resource={members}
        onRetry={reload}
        empty={{
          when: (all) => all.length === 0,
          show: (
            <Card>
              <StateMessage icon={UsersRound} title={t("roster.empty.title")} text={t("roster.empty.text")} />
            </Card>
          ),
        }}
      >
        {(all) => <Members all={all} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Members({ all, onChanged }: { all: readonly RosterMember[]; onChanged: () => void }) {
  const t = useTexts();
  const { summary } = useFrame();
  const [isOnlyPending, setIsOnlyPending] = useState(false);
  const [selected, setSelected] = useState<Selection>(new Set());
  const [done, setDone] = useState<string>();
  // Until leaving the roster: how many documents somebody has pending does not say that one has just been asked for.
  const [asked, setAsked] = useState<Selection>(new Set());
  const [written, setWritten] = useState("");
  const [section, setSection] = useState(EVERY);
  const sections = choicesOf(all.map((member) => member.section));
  const chosen = inUse(section, sections);
  const shown = all.filter((member) => (chosen === EVERY || member.section?.id === chosen) && (!isOnlyPending || isPending(member)) && isNamed(member, written));
  const count = shown.length === 1 ? t("roster.one") : t("roster.count", { count: shown.length });

  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      <Toolbar>
        <SearchField label={t("roster.search")} value={written} onChange={setWritten} className="compact:w-sidebar-width" />
        <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
        <FilterToggle label={t("roster.pending.only")} count={all.filter(isPending).length} isOn={isOnlyPending} onChange={setIsOnlyPending} />
      </Toolbar>
      <p role="status" className="sr-only">{count}</p>
      <DataTable
        label={t("roster.list")}
        rows={shown}
        columns={columns(t)}
        rowId={({ id }) => id}
        rowName={fullName}
        rowHref={({ id }) => `${ROUTES.roster}/${id}`}
        inBrief={(member) => memberInBrief(t, member, asked.has(member.id))}
        footer={count}
        empty={
          <Card>
            <StateMessage icon={Search} title={t("roster.none.title")} text={t("roster.none.text")} />
          </Card>
        }
        selection={
          canAsk(summary)
            ? {
                selected,
                onChange: (next) => {
                  setSelected(next);
                  setDone(undefined);
                },
                countLabel: (n) => t(n === 1 ? "roster.selected.one" : "roster.selected.many", { count: n }),
                done: done ? { text: done, onClose: () => setDone(undefined) } : undefined,
                actions: (ids, main) => (
                  <AskDocument
                    variant={main}
                    members={shown.filter(({ id }) => ids.includes(id))}
                    onAsked={(reached) => {
                      setAsked(new Set([...asked, ...reached]));
                      setSelected(new Set());
                      setDone(t("ask.done"));
                      onChanged();
                    }}
                    onOvertaken={onChanged}
                  />
                ),
              }
            : undefined
        }
      />
    </div>
  );
}

/** Without a number the server has not said it, and nobody is counted as pending. */
const isPending = ({ pendingDocuments = 0 }: RosterMember) => pendingDocuments > 0;

const fullName = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;

const APP: Readonly<Record<AppAccess, { kind: StatusKind; label: MessageKey }>> = {
  all: { kind: "done", label: "roster.app.all" },
  some: { kind: "neutral", label: "roster.app.some" },
  invited: { kind: "neutral", label: "roster.app.invited" },
  none: { kind: "action", label: "roster.app.none" },
};

/** Nothing about health, not even whether there is any. */
const columns = (t: ReturnType<typeof useTexts>): Column<RosterMember>[] => [
  {
    id: "member",
    header: t("roster.member"),
    width: 12,
    cell: (member) => (
      <span className="flex items-center gap-3 compact:gap-2">
        <Avatar name={fullName(member)} />
        <span className="flex min-w-0 flex-col">
          <span className="text-strong">{fullName(member)}</span>
          {member.adult && <span className="text-small text-ink-soft">{t("roster.adult")}</span>}
          {member.refusedConsents?.map(({ documentTypeId, name }) => (
            <StatusChip key={documentTypeId} kind="note" label={t("roster.refused", { name })} />
          ))}
        </span>
      </span>
    ),
  },
  {
    id: "section",
    header: t("requests.section"),
    width: 6,
    cell: ({ section }) => <span className="block text-small">{section?.name ?? t("roster.noSection")}</span>,
  },
  {
    id: "guardians",
    header: t("roster.guardians"),
    width: 10,
    cell: ({ guardians }) => <span className="block text-small">{guardians.map(fullName).join(", ") || t("roster.nobody")}</span>,
  },
  {
    id: "documents",
    header: t("roster.documents"),
    width: 9,
    // Without a number, the server has not said how they are: neither does this.
    cell: ({ pendingDocuments: count }) =>
      count === undefined ? null : count === 0 ? (
        <StatusChip kind="done" label={t("roster.documents.done")} />
      ) : (
        <StatusChip kind="action" label={t(count === 1 ? "roster.documents.one" : "roster.documents.many", { count })} />
      ),
  },
  {
    id: "app",
    header: t("roster.app"),
    width: 10.5,
    cell: (member) => {
      const { kind, label } = APP[appAccess(member)];
      return <StatusChip kind={kind} label={t(label)} />;
    },
  },
];
