"use client";

import { shortDate } from "@mikraal/common/formats";
import { linkRequests } from "@/lib/link-requests";
import type { LinkRequest } from "@/lib/link-requests/types";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { NothingWaiting } from "../requests/NothingWaiting";
import { RequestsPage } from "../requests/RequestsPage";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { LinkRequestDetail } from "./LinkRequestDetail";

/** Those who say in the app that they are already in the group. Nobody is let in from the list. */
export function LinkRequestsPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { refreshSummary, workspace } = useFrame();
  const [inbox, reload] = useResource(linkRequests.inbox);
  const queue = useQueue(REQUEST_AREAS["link-requests"], inbox.status === "ready" ? inbox.data : [], () => {
    reload();
    refreshSummary();
  });
  const { openId, waiting } = queue;
  const row = ({ id, name, surnames, createdAt, matches }: LinkRequest): TrayItem => ({
    id,
    title: `${name} ${surnames}`,
    subtitle: t(matches ? "links.matches" : "links.noMatch"),
    when: shortDate(createdAt, workspace.group.timeZone, locale),
  });

  return (
    <RequestsPage area="link-requests" outcome={queue.outcome}>
      <ResourceView
        resource={inbox}
        onRetry={reload}
        empty={{ when: () => waiting.length === 0 && !openId, show: <NothingWaiting text={t("links.empty")} /> }}
      >
        {() => (
          <ReviewTray label={t("links.list")} groups={[{ id: "all", items: waiting.map(row) }]} openId={openId} onOpen={queue.open}>
            {openId && (
              <LinkRequestDetail
                request={waiting.find(({ id }) => id === openId)}
                onSettled={(text) => queue.settle(openId, text, waiting.map(({ id }) => id))}
              />
            )}
          </ReviewTray>
        )}
      </ResourceView>
    </RequestsPage>
  );
}
