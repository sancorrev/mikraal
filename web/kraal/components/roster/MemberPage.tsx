"use client";

import Link from "next/link";
import { useCallback } from "react";
import { fieldText } from "@/lib/data-changes/describe";
import { fullDate } from "@/lib/dates";
import { ROUTES } from "@/lib/navigation/routes";
import { relationshipText } from "@/lib/relationship";
import { openAreas, REQUEST_AREAS } from "@/lib/requests/areas";
import { roster } from "@/lib/roster";
import type { MemberRecord, RecordGuardian } from "@/lib/roster/types";
import { useResource } from "@/lib/use-resource";
import { Facts, type Fact } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { MemberHealth } from "../health/MemberHealth";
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
        {(record) => <Loaded member={record} />}
      </ResourceView>
    </KraalPage>
  );
}

function Loaded({ member }: { member: MemberRecord }) {
  const t = useTexts();
  return (
    <div className="flex max-w-reading-max flex-col gap-5">
      {member.outsideSectionAge && <Notice>{t("member.outsideAge")}</Notice>}
      <PendingData id={member.pendingDataChangeId} />
      <MemberDocuments memberId={member.id} />
      <Data member={member} />
      <Section level={2} title={t(member.adult ? "member.actors" : "member.guardians")}>
        {member.holder && <p>{t(member.holder.confirmed ? "member.holder.confirmed" : "member.holder.unconfirmed")}</p>}
        {member.guardians.length === 0 ? (
          <p>{t("roster.nobody")}</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {member.guardians.map((guardian) => (
              <Guardian key={guardian.personId} guardian={guardian} />
            ))}
          </ul>
        )}
      </Section>
      <MemberHealth member={member} />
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
    <div className="flex flex-col items-start gap-3">
      <Notice>{t("member.pendingData")}</Notice>
      {isTheirs && (
        <Button asChild>
          <Link href={`${REQUEST_AREAS["data-changes"]}/${id}`} prefetch={false}>{t("member.pendingData.open")}</Link>
        </Button>
      )}
    </div>
  );
}

function Data({ member }: { member: MemberRecord }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const day = (date: string) => fullDate(date, timeZone, locale);
  const optional = (["address", "phone", "school"] as const).flatMap((field): Fact[] => {
    const value = fieldText(member, field, day);
    return value ? [{ label: t(`data.${field}`), value }] : [];
  });
  return (
    <Section level={2} title={t("member.data")}>
      <Facts
        facts={[
          { label: t("data.birthDate"), value: day(member.birthDate) },
          { label: t("member.section"), value: member.section?.name ?? t("roster.noSection") },
          ...(member.inGroupSince ? [{ label: t("member.since"), value: member.inGroupSince }] : []),
          ...optional,
        ]}
      />
    </Section>
  );
}

function Guardian({ guardian: { name, surnames, relationship, rights, appState } }: { guardian: RecordGuardian }) {
  const t = useTexts();
  const kinship = relationshipText(t, relationship);
  return (
    <li className="flex flex-col gap-3">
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
    </li>
  );
}
