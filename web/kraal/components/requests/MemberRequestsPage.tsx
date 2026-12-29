"use client";

import { shortDate } from "@mikraal/common/formats";
import { useState } from "react";
import type { Schemas } from "@/lib/api/client";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { REQUEST_AREAS, type RequestArea } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { useResource } from "@/lib/use-resource";
import { ChoiceFilter } from "../ChoiceFilter";
import { useFrame } from "../frame/FrameContext";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { NothingWaiting } from "./NothingWaiting";
import { RequestsPage } from "./RequestsPage";

/** What a list of requests about members says of each one. */
export interface MemberRequest {
  id: string;
  member: Schemas["HealthMember"];
  submittedAt: string;
}

/** The one that is open. `request` is missing when it is not in the list: it is resolved, or not for this person. */
export interface OpenRequest<T> {
  id: string;
  request: T | undefined;
  onSettled: (text: string) => void;
}

interface MemberRequestsPageProps<T extends MemberRequest> {
  area: RequestArea;
  /** Stable: outside the component. */
  load: (signal: AbortSignal) => Promise<T[]>;
  /** «Cambios de datos por responder». */
  listLabel: string;
  /** What will appear here, when there is nothing. */
  emptyText: string;
  /** What the request is about, in a few words that anybody could read over a shoulder. */
  describe: (request: T) => string;
  children: (open: OpenRequest<T>) => React.ReactNode;
}

/** The requests of an area that are about members: filtered by section, oldest first, one open at a time. */
export function MemberRequestsPage<T extends MemberRequest>({ area, load, listLabel, emptyText, describe, children }: MemberRequestsPageProps<T>) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { refreshSummary, workspace } = useFrame();
  const [inbox, reload] = useResource(load);
  const [section, setSection] = useState(EVERY);
  const queue = useQueue(REQUEST_AREAS[area], inbox.status === "ready" ? inbox.data : [], () => {
    reload();
    refreshSummary();
  });
  const sections = choicesOf(queue.waiting.map(({ member }) => member.section));
  const chosen = inUse(section, sections);
  const shown = queue.waiting.filter(({ member }) => chosen === EVERY || member.section?.id === chosen);
  const { openId } = queue;

  const row = (request: T): TrayItem => ({
    id: request.id,
    title: `${request.member.name} ${request.member.surnames}`,
    subtitle: [request.member.section?.name, describe(request)].filter(Boolean).join(" · "),
    when: shortDate(request.submittedAt, workspace.group.timeZone, locale),
  });

  return (
    <RequestsPage area={area} outcome={queue.outcome}>
      <ResourceView
        resource={inbox}
        onRetry={reload}
        empty={{ when: () => queue.waiting.length === 0 && !openId, show: <NothingWaiting text={emptyText} /> }}
      >
        {() => (
          <div className="flex flex-col gap-6 desktop:gap-4">
            <ChoiceFilter
              label={t("requests.section")}
              every={t("requests.everySection")}
              choices={sections}
              value={chosen}
              onChange={(id) => {
                setSection(id);
                queue.open(undefined);
              }}
            />
            <ReviewTray label={listLabel} groups={[{ id: EVERY, items: shown.map(row) }]} openId={openId} onOpen={queue.open}>
              {openId &&
                children({
                  id: openId,
                  request: queue.waiting.find(({ id }) => id === openId),
                  onSettled: (text) => queue.settle(openId, text, shown.map(({ id }) => id)),
                })}
            </ReviewTray>
          </div>
        )}
      </ResourceView>
    </RequestsPage>
  );
}
