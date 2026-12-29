"use client";

import { useCallback, useState } from "react";
import { fullDate, moment } from "@/lib/dates";
import { asApiError } from "@/lib/api/errors";
import { enrollments } from "@/lib/enrollments";
import type { Enrollment, InboxEnrollment, Occupancy } from "@/lib/enrollments/types";
import type { MessageKey } from "@/lib/i18n";
import { decide } from "@/lib/requests/overtaken";
import { useResource } from "@/lib/use-resource";
import { relationshipText } from "@/lib/relationship";
import { Facts, type Fact } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { Resolved } from "../requests/Resolved";
import { DetailLayout } from "../review/DetailLayout";
import { ReviewHeader } from "../review/ReviewHeader";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { AdmitDialog } from "./AdmitDialog";
import { FamilyBlock, KraalOnlyBlock } from "../Audience";
import { RejectDialog } from "./RejectDialog";
import { noticeMarks, stateText } from "./texts";
import { WaitlistDialog } from "./WaitlistDialog";

interface EnrollmentDetailProps {
  id: string;
  occupancy: readonly Occupancy[];
  /** The ones in view, to lead to a duplicate that is among them. */
  inList: readonly InboxEnrollment[];
  onOpen: (id: string) => void;
  onSettled: (id: string, text: string) => void;
  /** The places on screen are old: the section has filled up meanwhile. */
  onSectionFull: () => void;
}

/** Everything the family sent, and the answers. */
export function EnrollmentDetail({ id, onSettled, ...rest }: EnrollmentDetailProps) {
  const [resource, reload] = useResource(useCallback((signal: AbortSignal) => enrollments.one(id, signal), [id]));
  return (
    <ResourceView resource={resource} onRetry={reload}>
      {(enrollment) => (
        <Loaded enrollment={enrollment} onOvertaken={reload} onSettled={(text) => onSettled(id, text)} {...rest} />
      )}
    </ResourceView>
  );
}

type Asking = "admit" | "waitlist" | "reject";
const DONE: Readonly<Record<Asking, MessageKey>> = {
  admit: "enrollments.done.admit",
  waitlist: "enrollments.done.waitlist",
  reject: "enrollments.done.reject",
};

interface LoadedProps extends Pick<EnrollmentDetailProps, "occupancy" | "inList" | "onOpen" | "onSectionFull"> {
  enrollment: Enrollment;
  /** Somebody else has decided it: what is on screen is old. */
  onOvertaken: () => void;
  onSettled: (text: string) => void;
}

function Loaded({ enrollment, occupancy, inList, onOpen, onSectionFull, onOvertaken, onSettled }: LoadedProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [asking, setAsking] = useState<Asking>();
  const name = `${enrollment.name} ${enrollment.surnames}`;
  const describe = (one: Enrollment) => stateText(t, one, (at) => moment(at, timeZone, locale));
  const isWaiting = enrollment.status === "submitted" || enrollment.status === "waitlisted";

  const answer = (kind: Asking) => ({
    enrollment,
    isOpen: asking === kind,
    onOpenChange: (isOpen: boolean) => setAsking(isOpen ? kind : undefined),
    onOvertaken: onSettled,
    /** Sends it, and says how it is now if somebody else got there first. */
    onDecide: async (act: () => Promise<unknown>) => {
      await decide(act, async () => {
        const now = describe(await enrollments.one(enrollment.id));
        onOvertaken();
        return now;
      }).catch((error: unknown) => {
        if (asApiError(error).code === "section-full") onSectionFull();
        throw error;
      });
      onSettled(t(DONE[kind], { name }));
    },
  });

  return (
    <>
      <DetailLayout
        header={
          <ReviewHeader title={name}>
            {enrollment.submittedAt &&
              t(enrollment.forWhom === "self" ? "enrollments.sent.self" : "enrollments.sent.child", {
                date: moment(enrollment.submittedAt, timeZone, locale),
              })}
          </ReviewHeader>
        }
        state={
          (enrollment.status === "waitlisted" || enrollment.notices.length > 0) && (
            <div className="flex flex-col gap-3">
              {enrollment.status === "waitlisted" && <p>{describe(enrollment)}</p>}
              <Notices enrollment={enrollment} inList={inList} onOpen={onOpen} />
            </div>
          )
        }
        actions={
          isWaiting ? (
            <div className="flex flex-col gap-2">
              <Button variant="primary" size="lg" onClick={() => setAsking("admit")}>
                {t("enrollments.admit")}
              </Button>
              {enrollment.status === "submitted" && (
                <Button size="lg" onClick={() => setAsking("waitlist")}>
                  {t("enrollments.waitlist")}
                </Button>
              )}
              <Button size="lg" onClick={() => setAsking("reject")}>
                {t("change.reject")}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {enrollment.familyMessage && <FamilyBlock><p className="whitespace-pre-line">{enrollment.familyMessage}</p></FamilyBlock>}
              {enrollment.internalNote && <KraalOnlyBlock><p className="whitespace-pre-line">{enrollment.internalNote}</p></KraalOnlyBlock>}
              <Resolved what={describe(enrollment)} onContinue={() => onSettled(describe(enrollment))} />
            </div>
          )
        }
      >
        <Section title={t("enrollments.data")}>
          <MemberFacts enrollment={enrollment} />
        </Section>
        <GuardiansSection enrollment={enrollment} />
      </DetailLayout>
      <AdmitDialog occupancy={occupancy} {...answer("admit")} />
      <WaitlistDialog {...answer("waitlist")} />
      <RejectDialog {...answer("reject")} />
    </>
  );
}

function Notices({ enrollment, inList, onOpen }: Pick<LoadedProps, "enrollment" | "inList" | "onOpen">) {
  const t = useTexts();
  const marks = noticeMarks(t, enrollment.notices);
  const twin = inList.find(({ id }) => enrollment.possibleDuplicates?.includes(id));
  const isDuplicate = enrollment.notices.includes("possible-duplicate");
  if (marks.length === 0) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {marks.map((mark) => <StatusChip key={mark.label} {...mark} />)}
      </div>
      {isDuplicate && <p className="text-small">{t("enrollments.duplicate.text")}</p>}
      {twin && <Button size="sm" onClick={() => onOpen(twin.id)}>{t("enrollments.duplicate.open")}</Button>}
    </div>
  );
}

function MemberFacts({ enrollment }: { enrollment: Enrollment }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { birthDate, ageInRound, section, siblingsInGroup, memberEmail, emergencyContact } = enrollment;
  const facts: Fact[] = [
    { label: t("enrollments.birthDate"), value: `${fullDate(birthDate, timeZone, locale)} · ${t("enrollments.age", { age: ageInRound })}` },
    { label: t("enrollments.section"), value: section?.name ?? t("enrollments.noSection") },
    ...(siblingsInGroup ? [{ label: t("enrollments.siblings"), value: siblingsInGroup }] : []),
    ...(memberEmail ? [{ label: t("enrollments.memberEmail"), value: memberEmail }] : []),
    ...(emergencyContact
      ? [{ label: t("enrollments.emergency"), value: `${emergencyContact.name} · ${emergencyContact.phone}` }]
      : []),
  ];
  return <Facts facts={facts} />;
}

function GuardiansSection({ enrollment: { forWhom, guardians } }: { enrollment: Enrollment }) {
  const t = useTexts();
  return (
    <Section title={t(forWhom === "self" ? "enrollments.relatives" : "enrollments.guardians")}>
      {guardians.length === 0 ? (
        <p>{t("enrollments.relatives.none")}</p>
      ) : (
        <ul className="flex flex-col gap-4 compact:gap-3">
          {guardians.map((guardian) => (
            <li key={guardian.index} className="flex flex-col gap-1 wrap-anywhere compact:gap-0">
              <span className="text-strong">{`${guardian.name} ${guardian.surnames}`}</span>
              <span className="text-small text-ink-soft">
                {[
                  relationshipText(t, guardian.relationship),
                  guardian.applicant ? t("enrollments.applicant") : undefined,
                  guardian.email ?? t("enrollments.noEmail"),
                ].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
