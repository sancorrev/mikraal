"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { fieldText } from "@/lib/data-changes/describe";
import { fullDate } from "@/lib/dates";
import { peopleOfRecord } from "@/lib/families/people";
import { ROUTES } from "@/lib/navigation/routes";
import { relationshipText } from "@/lib/relationship";
import { openAreas, REQUEST_AREAS } from "@/lib/requests/areas";
import { withdrawalHref } from "@/lib/rights-requests/routes";
import { roster } from "@/lib/roster";
import type { MemberRecord, RecordGuardian } from "@/lib/roster/types";
import { useResource } from "@/lib/use-resource";
import { BrandPanel } from "../BrandPanel";
import { DoneNotice } from "../DoneNotice";
import { Facts, type Fact } from "../Facts";
import { PersonInvitation } from "../families/PersonInvitation";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { MemberHealth } from "../health/MemberHealth";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Notice } from "../Notice";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { MemberDocuments } from "./MemberDocuments";

/** Somebody's record, to be read. */
export function MemberPage({ id }: { id: string }) {
  const t = useTexts();
  const [member, reload] = useResource(useCallback((signal: AbortSignal) => roster.member(id, signal), [id]));
  const title = member.status === "ready" ? `${member.data.name} ${member.data.surnames}` : t("roster.member");
  return (
    <KraalPage title={title} trail={[{ label: t("nav.roster"), href: ROUTES.roster }]}>
      <ResourceView resource={member} onRetry={reload}>
        {(record) => <Loaded member={record} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Loaded({ member, onChanged }: { member: MemberRecord; onChanged: () => void }) {
  const t = useTexts();
  const [done, setDone] = useState<string>();
  const { invitations } = member;
  /** What whoever manages families can do for somebody to have an account. Only they are given the invitations. */
  const invitationOf = (personId: string) => {
    const person = peopleOfRecord(member).find(({ id }) => id === personId);
    if (!invitations || !person) return null;
    return (
      <PersonInvitation
        person={person}
        sees={personId === member.id ? [] : [`${member.name} ${member.surnames}`]}
        invitations={invitations}
        onDone={(text) => {
          setDone(text);
          onChanged();
        }}
        onOvertaken={onChanged}
      />
    );
  };
  return (
    <div className="flex flex-col gap-5 desktop:gap-4">
      {member.outsideSectionAge && (
        <Notice tone="attention">
          <p>{t("member.outsideAge")}</p>
        </Notice>
      )}
      <PendingData id={member.pendingDataChangeId} />
      <RecordLayout
        documents={<MemberDocuments memberId={member.id} />}
        summary={<Data member={member} />}
        people={
          <Section level={2} title={t(member.adult ? "member.actors" : "member.guardians")}>
            <DoneNotice text={done} />
            {member.holder && (
              <div className="flex flex-col gap-3">
                <p>{t(member.holder.confirmed ? "member.holder.confirmed" : "member.holder.unconfirmed")}</p>
                <Facts facts={[{ label: t("member.holder.app"), value: t(`member.app.${member.holder.appState}`) }]} />
                {invitationOf(member.id)}
              </div>
            )}
            {member.guardians.length === 0 ? (
              <p>{t("roster.nobody")}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {member.guardians.map((guardian) => (
                  <Guardian key={guardian.personId} guardian={guardian}>
                    {invitationOf(guardian.personId)}
                  </Guardian>
                ))}
              </ul>
            )}
          </Section>
        }
        health={<MemberHealth member={member} />}
      />
    </div>
  );
}

interface RecordLayoutProps {
  documents: React.ReactNode;
  summary: React.ReactNode;
  people: React.ReactNode;
  health: React.ReactNode;
}

/**
 * What is worked with on the left and, in a column on the right, the summary of who it is. Without room for both, one
 * under another, in the order it is read.
 */
function RecordLayout({ documents, summary, people, health }: RecordLayoutProps) {
  return (
    <div className="@container">
      <div className="flex flex-col gap-5 desktop:gap-4 @min-[54rem]:grid @min-[54rem]:grid-cols-[minmax(0,1fr)_18rem] @min-[54rem]:grid-rows-[auto_auto_1fr] @min-[54rem]:items-start">
        <div className="flex min-w-0 flex-col gap-5 desktop:gap-4">{documents}</div>
        <div className="min-w-0 @min-[54rem]:col-start-2 @min-[54rem]:row-span-3 @min-[54rem]:row-start-1">{summary}</div>
        <div className="min-w-0 @min-[54rem]:col-start-1">{people}</div>
        <div className="min-w-0 @min-[54rem]:col-start-1">{health}</div>
      </div>
    </div>
  );
}

/** Only leads there whoever answers the changes of data, as the server says. */
function PendingData({ id }: { id: string | undefined }) {
  const t = useTexts();
  const { summary } = useFrame();
  if (!id) return null;
  const isTheirs = summary.status === "ready" && openAreas(summary.data).some(({ key }) => key === "data-changes");
  return (
    <Notice
      tone="attention"
      action={
        isTheirs && (
          <Button asChild size="sm">
            <Link href={`${REQUEST_AREAS["data-changes"]}/${id}`} prefetch={false}>{t("member.pendingData.open")}</Link>
          </Button>
        )
      }
    >
      <p>{t("member.pendingData")}</p>
    </Notice>
  );
}

function Data({ member }: { member: MemberRecord }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { summary, workspace } = useFrame();
  const { timeZone } = workspace.group;
  const day = (date: string) => fullDate(date, timeZone, locale);
  // Whoever answers what the families ask about leaving is who can handle it, as the server says.
  const canWithdraw = summary.status === "ready" && openAreas(summary.data).some(({ key }) => key === "rights-requests");
  const section = member.section?.name ?? t("roster.noSection");
  const optional = (["address", "phone", "school"] as const).flatMap((field): Fact[] => {
    const value = fieldText(member, field, day);
    return value ? [{ label: t(`data.${field}`), value }] : [];
  });
  return (
    <div className="flex flex-col gap-4">
      {/* Only in the column: on a phone the title of the page already is this big. */}
      <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[38%]" />} className="hidden @min-[54rem]:block">
        <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
          <p className="text-heading">{member.name} {member.surnames}</p>
          <p>{section}</p>
        </div>
      </BrandPanel>
      <Section level={2} title={t("member.data")}>
        <Facts
          facts={[
            { label: t("data.birthDate"), value: day(member.birthDate) },
            { label: t("member.section"), value: section },
            ...(member.inGroupSince ? [{ label: t("member.since"), value: member.inGroupSince }] : []),
            ...optional,
          ]}
        />
      </Section>
      {canWithdraw && (
        <Button asChild variant="ghost" className="self-center text-ink-soft hover:text-ink">
          <Link href={withdrawalHref(member.id)} prefetch={false}>{t("leave.open")}</Link>
        </Button>
      )}
    </div>
  );
}

function Guardian({ guardian: { name, surnames, relationship, rights, appState }, children }: { guardian: RecordGuardian; children: React.ReactNode }) {
  const t = useTexts();
  const kinship = relationshipText(t, relationship);
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 compact:gap-2 compact:py-3">
      <p className="text-strong">
        {name} {surnames}
        {kinship && <span className="text-body text-ink-soft"> · {kinship}</span>}
      </p>
      <Facts
        facts={[
          { label: t("member.app"), value: t(`member.app.${appState}`) },
          { label: t("member.rights"), value: rights.map((right) => t(`right.${right}`)).join(", ") || t("member.rights.none") },
        ]}
      />
      {children}
    </li>
  );
}
