"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { fullDate, moment } from "@/lib/dates";
import { invitationsIn } from "@/lib/families/inviting";
import { peopleOfRecord } from "@/lib/families/people";
import { linkRequests } from "@/lib/link-requests";
import type { LinkRequest } from "@/lib/link-requests/types";
import { ROUTES } from "@/lib/navigation/routes";
import { decide } from "@/lib/requests/overtaken";
import { roster } from "@/lib/roster";
import type { MemberRecord } from "@/lib/roster/types";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { PersonInvitation } from "../families/PersonInvitation";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { Resolved } from "../requests/Resolved";
import { DecisionForm } from "../review/DecisionForm";
import { DetailLayout } from "../review/DetailLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

interface LinkRequestDetailProps {
  /** Missing when it is not in the list: somebody has already answered it. */
  request: LinkRequest | undefined;
  onSettled: (text: string) => void;
}

export function LinkRequestDetail({ request, onSettled }: LinkRequestDetailProps) {
  const t = useTexts();
  if (!request) return <Resolved what={t("links.gone")} onContinue={() => onSettled(t("links.gone"))} />;
  return <Waiting request={request} onSettled={onSettled} />;
}

/** What has been written, whom it matches and the way to invite them: always a person's decision, one by one. */
function Waiting({ request, onSettled }: { request: LinkRequest; onSettled: (text: string) => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [isClosing, setIsClosing] = useState(false);
  const [invited, setInvited] = useState<string>();
  const name = `${request.name} ${request.surnames}`;
  const verb = invited ? "links.closeInvited" : "links.close";
  const settle = () => onSettled(t("links.done", { name }));
  return (
    <>
      <DetailLayout
        header={<ReviewHeader title={t("links.of", { name })}>{t("links.sent", { date: moment(request.createdAt, timeZone, locale) })}</ReviewHeader>}
        actions={
          <Button size="lg" className="w-full" variant={invited ? "primary" : undefined} onClick={() => setIsClosing(true)}>
            {t(verb)}
          </Button>
        }
      >
        <Notice tone="attention">
          <p>{t("links.proof")}</p>
        </Notice>
        <Section title={t("links.written")}>
          <Facts
            facts={[
              { label: t("links.name"), value: name },
              { label: t("data.birthDate"), value: fullDate(request.birthDate, timeZone, locale) },
            ]}
          />
        </Section>
        {request.matches ? <Match memberId={request.matches} done={invited} onInvited={setInvited} /> : <NoMatch />}
      </DetailLayout>
      <ReviewDialog isOpen={isClosing} onOpenChange={setIsClosing}>
        <DecisionForm
          title={t(`${verb}.title`, { name })}
          description={t("links.close.text")}
          confirmLabel={t(invited ? "links.closeInvited" : "links.close.confirm")}
          onConfirm={() => decide(() => linkRequests.close(request.id), async () => t("links.gone"), GONE)}
          onDone={() => {
            setIsClosing(false);
            settle();
          }}
          onOvertaken={settle}
        />
      </ReviewDialog>
    </>
  );
}

const GONE: ReadonlySet<string> = new Set(["not-found"]);

interface MatchProps {
  memberId: string;
  done: string | undefined;
  onInvited: (text: string) => void;
}

function Match({ memberId, done, onInvited }: MatchProps) {
  const t = useTexts();
  const [record, reload] = useResource(useCallback((signal: AbortSignal) => roster.member(memberId, signal), [memberId]));
  return (
    <Section title={t("links.match")}>
      <ResourceView resource={record} onRetry={reload}>
        {(member) => (
          <>
            <p className="text-strong">{[`${member.name} ${member.surnames}`, member.section?.name].filter(Boolean).join(" · ")}</p>
            <p>{t("links.match.app")}</p>
            <DoneNotice text={done} />
            <Guardians
              member={member}
              onDone={(text) => {
                onInvited(text);
                reload();
              }}
              onOvertaken={reload}
            />
            <Button asChild size="sm" className="self-start">
              <Link href={`${ROUTES.roster}/${member.id}`}>{t("links.match.open", { name: member.name })}</Link>
            </Button>
          </>
        )}
      </ResourceView>
    </Section>
  );
}

function Guardians({ member, onDone, onOvertaken }: { member: MemberRecord; onDone: (text: string) => void; onOvertaken: () => void }) {
  const t = useTexts();
  const people = peopleOfRecord(member);
  if (people.length === 0) return <p>{t("links.match.nobody")}</p>;
  return (
    <ul className="flex flex-col gap-5 compact:gap-4">
      {people.map((person) => (
        <li key={person.id} className="flex flex-col gap-3 compact:gap-2">
          <Facts facts={[{ label: `${person.name} ${person.surnames}`, value: t(`member.app.${person.appState}`) }]} />
          <PersonInvitation
            person={person}
            sees={person.id === member.id ? [] : [`${member.name} ${member.surnames}`]}
            invitations={invitationsIn([member])}
            onDone={onDone}
            onOvertaken={onOvertaken}
          />
        </li>
      ))}
    </ul>
  );
}

function NoMatch() {
  const t = useTexts();
  return (
    <Section title={t("links.noMatch")}>
      <p>{t("links.noMatch.text")}</p>
      <Button asChild size="sm" className="self-start">
        <Link href={ROUTES.families}>{t("links.noMatch.open")}</Link>
      </Button>
    </Section>
  );
}
