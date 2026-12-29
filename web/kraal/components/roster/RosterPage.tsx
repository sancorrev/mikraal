"use client";

import { Search, UsersRound } from "lucide-react";
import { useId, useState } from "react";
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
import { DoneNotice } from "../DoneNotice";
import { FilterChips } from "../FilterChips";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { CurrentPeriod } from "../periods/CurrentPeriod";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip, type StatusKind } from "../StatusChip";
import { useTexts } from "../Texts";
import { Avatar } from "../ui/avatar";
import { Card } from "../ui/card";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { AskDocument } from "./AskDocument";

/** Everybody this person can see, to find somebody and open their record. */
export function RosterPage() {
  const t = useTexts();
  const [members, reload] = useResource(roster.members);
  // Whoever is refused the list does not manage the reviews: nothing is said of them.
  const [reviews] = useResource(periods.list);
  const canReview = reviews.status === "ready";
  return (
    <KraalPage title={t("nav.roster")} action={canReview ? { label: t("periods.new"), href: NEW_PERIOD } : undefined}>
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

type Papers = "every" | "pending";

function Members({ all, onChanged }: { all: readonly RosterMember[]; onChanged: () => void }) {
  const t = useTexts();
  const { summary } = useFrame();
  const [papers, setPapers] = useState<Papers>("every");
  const [selected, setSelected] = useState<Selection>(new Set());
  const [done, setDone] = useState<string>();
  const searchId = useId();
  const [written, setWritten] = useState("");
  const [section, setSection] = useState(EVERY);
  const sections = choicesOf(all.map((member) => member.section));
  const chosen = inUse(section, sections);
  const shown = all.filter((member) => (chosen === EVERY || member.section?.id === chosen) && (papers === "every" || isPending(member)) && isNamed(member, written));
  const count = shown.length === 1 ? t("roster.one") : t("roster.count", { count: shown.length });

  return (
    <div className="flex flex-col gap-4">
      <Field className="tablet:max-w-reading-max">
        <FieldLabel htmlFor={searchId}>{t("roster.search")}</FieldLabel>
        <span className="flex items-center gap-3">
          <Search aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {/* The browser does not suggest the names that were looked for before. */}
          <Input id={searchId} type="search" autoComplete="off" value={written} onChange={(event) => setWritten(event.target.value)} />
        </span>
      </Field>
      <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
      <FilterChips
        label={t("roster.pending")}
        options={[
          { id: "every", label: t("roster.pending.every") },
          { id: "pending", label: t("roster.pending.only"), count: all.filter(isPending).length },
        ]}
        value={papers}
        onChange={setPapers}
      />
      <DoneNotice text={done} />
      <p role="status" className="sr-only">{count}</p>
      {shown.length === 0 ? (
        <Card>
          <StateMessage icon={Search} title={t("roster.none.title")} text={t("roster.none.text")} />
        </Card>
      ) : (
        <DataTable
          label={t("roster.list")}
          rows={shown}
          columns={columns(t)}
          rowId={({ id }) => id}
          rowName={fullName}
          rowHref={({ id }) => `${ROUTES.roster}/${id}`}
          footer={count}
          selection={
            canAsk(summary)
              ? {
                  selected,
                  onChange: (next) => {
                    setSelected(next);
                    setDone(undefined);
                  },
                  countLabel: (n) => t(n === 1 ? "roster.selected.one" : "roster.selected.many", { count: n }),
                  actions: (ids) => (
                    <AskDocument
                      members={shown.filter(({ id }) => ids.includes(id))}
                      onAsked={() => {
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
      )}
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
      <span className="flex items-center gap-3">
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
    width: 8,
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
    width: 11.5,
    cell: (member) => {
      const { kind, label } = APP[appAccess(member)];
      return <StatusChip kind={kind} label={t(label)} />;
    },
  },
];
