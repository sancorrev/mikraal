"use client";

import { shortDate } from "@mikraal/common/formats";
import { useCallback, useState } from "react";
import { EVERY, inUse } from "@/lib/choices";
import { enrollments } from "@/lib/enrollments";
import { bySection, type SectionQueue } from "@/lib/enrollments/by-section";
import type { InboxEnrollment, WaitingStatus } from "@/lib/enrollments/types";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { useResource } from "@/lib/use-resource";
import { ChoiceFilter } from "../ChoiceFilter";
import { useFrame } from "../frame/FrameContext";
import { NothingWaiting } from "../requests/NothingWaiting";
import { RequestsPage } from "../requests/RequestsPage";
import { ReviewTray, type TrayGroup } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { EnrollmentDetail } from "./EnrollmentDetail";
import { noticeMarks, placesText } from "./texts";

const AREAS = { submitted: "enrollments", waitlisted: "waitlist" } as const;
const NO_SECTION = "none";
const sectionKey = ({ place }: SectionQueue) => place?.section.id ?? NO_SECTION;

/** The applications that wait for an answer, or those in the waiting list, by section. */
export function EnrollmentsPage({ status }: { status: WaitingStatus }) {
  const t = useTexts();
  const { refreshSummary } = useFrame();
  const [inbox, reload] = useResource(useCallback((signal: AbortSignal) => enrollments.inbox(status, signal), [status]));
  const [chosen, setChosen] = useState(EVERY);
  const area = AREAS[status];
  const loaded = inbox.status === "ready" ? inbox.data : undefined;
  const queue = useQueue(REQUEST_AREAS[area], loaded?.enrollments ?? [], () => {
    // The places have changed too.
    reload();
    refreshSummary();
  });
  const sections = loaded ? bySection({ ...loaded, enrollments: [...queue.waiting] }) : [];
  const choices = sections.map((one) => ({ id: sectionKey(one), name: one.place?.section.name ?? t("enrollments.noSection"), count: one.enrollments.length }));
  const section = inUse(chosen, choices);
  const shown = sections.filter((one) => section === EVERY || sectionKey(one) === section);
  const inView = shown.flatMap((one) => one.enrollments.map(({ id }) => id));

  return (
    <RequestsPage
      area={area}
      outcome={queue.outcome}
      filters={
        <ChoiceFilter
          label={t("requests.section")}
          every={t("requests.everySection")}
          choices={choices}
          value={section}
          onChange={(id) => {
            setChosen(id);
            queue.open(undefined);
          }}
        />
      }
    >
      <ResourceView
        resource={inbox}
        onRetry={reload}
        empty={{ when: () => sections.length === 0 && !queue.openId, show: <NothingWaiting text={t(`enrollments.empty.${status}`)} /> }}
      >
        {({ sections: occupancy }) => (
          <SectionsTray sections={shown} openId={queue.openId} onOpen={queue.open}>
            {queue.openId && (
              <EnrollmentDetail
                id={queue.openId}
                occupancy={occupancy}
                inList={queue.waiting}
                onOpen={queue.open}
                onSettled={(id, text) => queue.settle(id, text, inView)}
                onSectionFull={reload}
              />
            )}
          </SectionsTray>
        )}
      </ResourceView>
    </RequestsPage>
  );
}

interface SectionsTrayProps {
  sections: readonly SectionQueue[];
  openId: string | undefined;
  onOpen: (id: string | undefined) => void;
  children: React.ReactNode;
}

function SectionsTray({ sections, children, ...tray }: SectionsTrayProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const row = (one: InboxEnrollment) => ({
    id: one.id,
    title: `${one.name} ${one.surnames}`,
    subtitle: t("enrollments.age", { age: one.ageInRound }),
    when: one.submittedAt ? shortDate(one.submittedAt, timeZone, locale) : "",
    marks: noticeMarks(t, one.notices),
  });
  const groups: TrayGroup[] = sections.map((section) => ({
    id: sectionKey(section),
    title: section.place?.section.name ?? t("enrollments.noSection"),
    note: section.place && placesText(t, section.place),
    items: section.enrollments.map(row),
  }));
  return (
    <ReviewTray label={t("enrollments.list")} groups={groups} {...tray}>
      {children}
    </ReviewTray>
  );
}
