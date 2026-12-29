"use client";

import { Mail, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useId, useState } from "react";
import { invitationsIn, INVITE_AT_MOST, openInvitation, lastInvitation } from "@/lib/families/inviting";
import { peopleOf, type AppPerson } from "@/lib/families/people";
import type { Invitation } from "@/lib/families/types";
import { ROUTES } from "@/lib/navigation/routes";
import { openAreas, REQUEST_AREAS } from "@/lib/requests/areas";
import { roster } from "@/lib/roster";
import { isNamed } from "@/lib/roster/search";
import type { AppState, RosterMember } from "@/lib/roster/types";
import type { Selection } from "@/lib/selection";
import { useResource } from "@/lib/use-resource";
import { DataTable, type Column } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { FilterChips } from "../FilterChips";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { OnlyManagers } from "../frame/OnlyManagers";
import { Notice } from "../Notice";
import { CannotDo } from "../review/CannotDo";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip, type StatusKind } from "../StatusChip";
import { useTexts } from "../Texts";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { DialogTitle } from "../ui/dialog";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { CancelForm } from "./CancelForm";
import { InviteForm } from "./InviteForm";

/** Whoever can have an account in the group, and how to let them in. */
export function FamiliesPage() {
  const t = useTexts();
  return (
    <KraalPage title={t("nav.families")}>
      <OnlyManagers>
        <Loaded />
      </OnlyManagers>
    </KraalPage>
  );
}

function Loaded() {
  const t = useTexts();
  const [members, reload] = useResource(roster.members);
  return (
    <>
      <p className="max-w-reading-max">{t("families.intro")}</p>
      <WaitingRequests />
      <ResourceView
        resource={members}
        onRetry={reload}
        empty={{
          when: (all) => all.length === 0,
          show: (
            <Card>
              <StateMessage icon={Mail} title={t("families.empty.title")} text={t("families.empty.text")} />
            </Card>
          ),
        }}
      >
        {(all) => <People members={all} onChanged={reload} />}
      </ResourceView>
    </>
  );
}

/** Those who say in the app that they are already in the group are answered in «Solicitudes». */
function WaitingRequests() {
  const t = useTexts();
  const { summary } = useFrame();
  const count = summary.status === "ready" ? openAreas(summary.data).find(({ key }) => key === "link-requests")?.count : undefined;
  if (!count) return null;
  return (
    <div className="flex flex-col items-start gap-3">
      <Notice>{t(count === 1 ? "families.requests.one" : "families.requests.many", { count })}</Notice>
      <Button asChild>
        <Link href={REQUEST_AREAS["link-requests"]}>{t("families.requests.open")}</Link>
      </Button>
    </div>
  );
}

const STATES: readonly AppState[] = ["not-invited", "invitation-sent", "invitation-rejected", "active"];
type StateFilter = AppState | "every";
const CHIPS: Readonly<Record<AppState, StatusKind>> = {
  "not-invited": "action",
  "invitation-sent": "neutral",
  "invitation-rejected": "action",
  active: "done",
};

const fullName = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;
/** The records they see besides their own. */
const seenBy = (person: AppPerson) => person.members.filter(({ id }) => id !== person.id).map(fullName);

function People({ members, onChanged }: { members: readonly RosterMember[]; onChanged: () => void }) {
  const t = useTexts();
  const searchId = useId();
  const [written, setWritten] = useState("");
  const [state, setState] = useState<StateFilter>("every");
  const [selected, setSelected] = useState<Selection>(new Set());
  const [done, setDone] = useState<string>();
  const people = peopleOf(members);
  const shown = people.filter(
    (person) => (state === "every" || person.appState === state) && [person, ...person.members].some((one) => isNamed(one, written)),
  );
  const count = shown.length === 1 ? t("families.one") : t("families.count", { count: shown.length });
  const settle = (text: string | undefined) => {
    setSelected(new Set());
    setDone(text);
    onChanged();
  };

  return (
    <div className="flex flex-col gap-4">
      <Field className="tablet:max-w-reading-max">
        <FieldLabel htmlFor={searchId}>{t("families.search")}</FieldLabel>
        <span className="flex items-center gap-3">
          <Search aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          <Input id={searchId} type="search" autoComplete="off" value={written} onChange={(event) => setWritten(event.target.value)} />
        </span>
      </Field>
      <FilterChips
        label={t("families.state")}
        options={[
          { id: "every", label: t("families.state.every") },
          ...STATES.map((id) => ({ id, label: t(`member.app.${id}`), count: people.filter(({ appState }) => appState === id).length })),
        ]}
        value={state}
        onChange={setState}
      />
      <DoneNotice text={done} />
      <p role="status" className="sr-only">{count}</p>
      {shown.length === 0 ? (
        <Card>
          <StateMessage icon={Search} title={t("families.none.title")} text={t("families.none.text")} />
        </Card>
      ) : (
        <DataTable
          label={t("families.list")}
          rows={shown}
          columns={columns(t)}
          rowId={({ id }) => id}
          rowName={fullName}
          // The addresses and the detail are in the record: the list does not have them.
          rowHref={({ members: [first] }) => `${ROUTES.roster}/${first!.id}`}
          footer={count}
          selection={{
            selected,
            onChange: (next) => {
              setSelected(next);
              setDone(undefined);
            },
            countLabel: (many) => t(many === 1 ? "families.selected.one" : "families.selected.many", { count: many }),
            actions: (ids) => <BulkActions people={shown.filter(({ id }) => ids.includes(id))} onDone={settle} />,
          }}
        />
      )}
    </div>
  );
}

interface BulkActionsProps {
  people: readonly AppPerson[];
  /** Without a text, somebody else had changed something: the list is loaded again. */
  onDone: (text?: string) => void;
}

/** Inviting the chosen ones, or cancelling what they have been sent. */
function BulkActions({ people, onDone }: BulkActionsProps) {
  const t = useTexts();
  const [asking, setAsking] = useState<"invite" | "cancel">();
  const invitable = people.filter(({ appState }) => appState !== "active");
  const pending = people.filter(({ appState }) => appState === "invitation-sent");
  const settle = (text?: string) => {
    setAsking(undefined);
    onDone(text);
  };
  return (
    <>
      <Button variant="plain" onClick={() => setAsking("invite")}>{t("invite.open")}</Button>
      {pending.length > 0 && <Button variant="plain" onClick={() => setAsking("cancel")}>{t("uninvite.selected")}</Button>}
      <ReviewDialog isOpen={asking !== undefined} onOpenChange={() => setAsking(undefined)}>
        {asking === "cancel" ? (
          <WithInvitations title={t("uninvite.selected")} people={pending}>
            {(sent) => (
              <CancelForm
                open={pending.flatMap((person) => {
                  const open = openInvitation(sent, person.id);
                  return open ? [{ id: open.id, name: fullName(person), email: open.email }] : [];
                })}
                onDone={settle}
                onOvertaken={settle}
              />
            )}
          </WithInvitations>
        ) : (
          <WithInvitations title={t("invite.open")} people={invitable}>
            {(sent) => (
              <InviteForm
                people={invitable.map((person) => ({
                  ...person,
                  sees: seenBy(person),
                  email: lastInvitation(sent, person.id)?.email,
                  isInvited: person.appState === "invitation-sent",
                }))}
                skipped={people.length - invitable.length}
                onDone={settle}
                onOvertaken={settle}
              />
            )}
          </WithInvitations>
        )}
      </ReviewDialog>
    </>
  );
}

interface WithInvitationsProps {
  title: string;
  people: readonly AppPerson[];
  children: (invitations: readonly Invitation[]) => React.ReactNode;
}

/**
 * The addresses are only in the records. They are asked for when somebody is going to act on them, only of the chosen
 * ones who have been invited, and never to fill the table.
 */
function WithInvitations({ title, people, children }: WithInvitationsProps) {
  const t = useTexts();
  // The dialog keeps the ones it was opened with.
  const [chosen] = useState(people);
  const isTooMany = chosen.length > INVITE_AT_MOST;
  const [sent, reload] = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const invited = isTooMany ? [] : chosen.filter(({ appState }) => appState !== "not-invited");
        const records = new Set(invited.map(({ members: [first] }) => first!.id));
        return invitationsIn(await Promise.all([...records].map((id) => roster.member(id, signal))));
      },
      [chosen, isTooMany],
    ),
  );
  if (isTooMany) return <CannotDo title={title} text={t("invite.tooMany", { max: INVITE_AT_MOST })} />;
  if (sent.status === "ready") return children(sent.data);
  return (
    <>
      <DialogTitle>{title}</DialogTitle>
      <ResourceView resource={sent} onRetry={reload}>{() => null}</ResourceView>
    </>
  );
}

const columns = (t: ReturnType<typeof useTexts>): Column<AppPerson>[] => [
  {
    id: "person",
    header: t("families.person"),
    width: 13,
    cell: (person) => (
      <span className="flex items-center gap-3">
        <Avatar name={fullName(person)} />
        <span className="flex min-w-0 flex-col">
          <span className="text-strong">{fullName(person)}</span>
          {person.confirmed !== undefined && <span className="text-small text-ink-soft">{t("families.adult")}</span>}
        </span>
      </span>
    ),
  },
  {
    id: "members",
    header: t("families.members"),
    width: 13,
    cell: (person) => (
      <span className="block text-small">
        {[...(person.confirmed === undefined ? [] : [t("families.own")]), ...seenBy(person)].join(", ")}
      </span>
    ),
  },
  {
    id: "app",
    header: t("roster.app"),
    width: 13,
    cell: ({ appState, confirmed }) => (
      <span className="flex flex-col items-start gap-1">
        <StatusChip kind={CHIPS[appState]} label={t(`member.app.${appState}`)} />
        {confirmed !== undefined && (
          <span className="text-small text-ink-soft">{t(confirmed ? "member.holder.confirmed" : "member.holder.unconfirmed")}</span>
        )}
      </span>
    ),
  },
];
