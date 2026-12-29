"use client";

import { shortDate } from "@mikraal/common/formats";
import { useCallback, useState } from "react";
import { enrollments } from "@/lib/enrollments";
import { bySection, type SectionQueue } from "@/lib/enrollments/by-section";
import type { InboxEnrollment, WaitingStatus } from "@/lib/enrollments/types";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { useResource } from "@/lib/use-resource";
import { FilterChips } from "../FilterChips";
import { useFrame } from "../frame/FrameContext";
import { NothingWaiting } from "../requests/NothingWaiting";
import { RequestsPage } from "../requests/RequestsPage";
import { ReviewTray, type TrayGroup } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { EnrollmentDetail } from "./EnrollmentDetail";
import { noticeMarks, placesText } from "./texts";

const AREAS = { submitted: "enrollments", waitlisted: "waitlist" } as const;
const EVERY_SECTION = "all";
const NO_SECTION = "none";
const sectionKey = ({ place }: SectionQueue) => place?.section.id ?? NO_SECTION;

/** The applications that wait for an answer, or those in the waiting list, by section. */
export function EnrollmentsPage({ status }: { status: WaitingStatus }) {
  const t = useTexts();
  const { refreshSummary } = useFrame();
  const [inbox, reload] = useResource(useCallback((signal: AbortSignal) => enrollments.inbox(status, signal), [status]));
  const [chosen, setChosen] = useState<string>(EVERY_SECTION);
  const area = AREAS[status];
  const loaded = inbox.status === "ready" ? inbox.data : undefined;
  const queue = useQueue(REQUEST_AREAS[area], loaded?.enrollments ?? [], () => {
    // The places have changed too.
    reload();
    refreshSummary();
  });
  const sections = loaded ? bySection({ ...loaded, enrollments: [...queue.waiting] }) : [];
  const isFiltering = sections.some((section) => sectionKey(section) === chosen);
  const shown = isFiltering ? sections.filter((section) => sectionKey(section) === chosen) : sections;
  const inView = shown.flatMap((section) => section.enrollments.map(({ id }) => id));

  return (
    <RequestsPage area={area} outcome={queue.outcome}>
      <ResourceView
        resource={inbox}
        onRetry={reload}
        empty={{ when: () => sections.length === 0 && !queue.openId, show: <NothingWaiting text={t(`enrollments.empty.${status}`)} /> }}
      >
        {({ sections: occupancy }) => (
          <div className="flex flex-col gap-6 desktop:gap-4">
            {sections.length > 1 && (
              <FilterChips
                label={t("requests.section")}
                value={isFiltering ? chosen : EVERY_SECTION}
                options={[
                  { id: EVERY_SECTION, label: t("requests.everySection") },
                  ...sections.map((section) => ({
                    id: sectionKey(section),
                    label: section.place?.section.name ?? t("enrollments.noSection"),
                    count: section.enrollments.length,
                  })),
                ]}
                onChange={(id) => {
                  setChosen(id);
                  queue.open(undefined);
                }}
              />
            )}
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
          </div>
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
