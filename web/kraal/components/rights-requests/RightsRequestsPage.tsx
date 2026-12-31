"use client";

import { shortDate } from "@mikraal/common/formats";
import { useState } from "react";
import { todayIn } from "@/lib/dates";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { rightsDesk } from "@/lib/rights-requests";
import { marksOf, memberName } from "@/lib/rights-requests/describe";
import type { RightsRequest } from "@/lib/rights-requests/types";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { FilterSelect } from "../FilterSelect";
import { useFrame } from "../frame/FrameContext";
import { ProblemText } from "../ProblemText";
import { NothingWaiting } from "../requests/NothingWaiting";
import { RequestsPage } from "../requests/RequestsPage";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { RightsRequestDetail } from "./RightsRequestDetail";

type State = "open" | "closed";
interface Loaded {
  requests: RightsRequest[];
  hasMore: boolean;
}
const loadOpen = async (signal: AbortSignal): Promise<Loaded> => ({ requests: await rightsDesk.open(signal), hasMore: false });
const loadClosed = (signal: AbortSignal): Promise<Loaded> => rightsDesk.closed(signal);

/** What families ask about leaving and about their data, by the day it has to be answered. */
export function RightsRequestsPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { refreshSummary, workspace } = useFrame();
  const { timeZone } = workspace.group;
  const [state, setState] = useState<State>("open");
  const [inbox, reload] = useResource(state === "open" ? loadOpen : loadClosed);
  const first = inbox.status === "ready" ? inbox.data : undefined;
  const [next, setNext] = useState<Loaded & { after: Loaded }>();
  const following = next && next.after === first ? next : undefined;
  const queue = useQueue(REQUEST_AREAS["rights-requests"], [...(first?.requests ?? []), ...(following?.requests ?? [])], () => {
    reload();
    refreshSummary();
  });
  const { openId, waiting } = queue;
  const more = useAction(async () => {
    const last = waiting.at(-1);
    if (!first || !last) return;
    const page = await rightsDesk.closed(new AbortController().signal, last.id);
    setNext({ after: first, requests: [...(following?.requests ?? []), ...page.requests], hasMore: page.hasMore });
  });
  const today = todayIn(timeZone);
  const row = (request: RightsRequest): TrayItem => ({
    id: request.id,
    title: memberName(t, request),
    // Without a section they are no longer in the group.
    subtitle: [request.section?.name, t(`rights.short.${request.kind === "withdrawal" ? "withdrawal" : request.section || request.status !== "submitted" ? "erasure" : "only-erasure"}`)].filter(Boolean).join(" · "),
    when: request.status === "submitted" ? t("rights.until", { date: shortDate(request.answerBy, timeZone, locale) }) : shortDate(request.resolvedAt ?? request.submittedAt, timeZone, locale),
    marks: marksOf(t, request, today),
  });

  return (
    <RequestsPage
      area="rights-requests"
      outcome={queue.outcome}
      filters={
        <FilterSelect<State>
          label={t("rights.filter")}
          value={state}
          every="open"
          onChange={(chosen) => {
            queue.open(undefined);
            setState(chosen);
          }}
          options={[{ id: "open", label: t("rights.filter.open") }, { id: "closed", label: t("rights.filter.closed") }]}
        />
      }
    >
      <ResourceView
        resource={inbox}
        onRetry={reload}
        empty={{ when: () => waiting.length === 0 && !openId, show: state === "open" ? <NothingWaiting text={t("rights.empty")} /> : <p>{t("rights.empty.closed")}</p> }}
      >
        {() => (
          <div className="flex flex-col items-start gap-3 *:first:w-full">
            <ReviewTray label={t("rights.list")} groups={[{ id: "all", items: waiting.map(row) }]} openId={openId} onOpen={queue.open}>
              {openId && <RightsRequestDetail id={openId} onSettled={(text) => queue.settle(openId, text, waiting.map(({ id }) => id))} />}
            </ReviewTray>
            {(following?.hasMore ?? first?.hasMore) && (
              <Button aria-disabled={more.isBusy} onClick={() => void more.run()}>
                {t(more.isBusy ? "common.busy" : "rights.more")}
              </Button>
            )}
            <ProblemText problem={more.problem} />
          </div>
        )}
      </ResourceView>
    </RequestsPage>
  );
}
