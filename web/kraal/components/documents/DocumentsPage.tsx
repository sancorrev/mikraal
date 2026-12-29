"use client";

import { shortDate } from "@mikraal/common/formats";
import { useState } from "react";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { documents } from "@/lib/documents";
import type { ReviewSummary } from "@/lib/documents/types";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { useResource } from "@/lib/use-resource";
import { ChoiceFilter } from "../ChoiceFilter";
import { useFrame } from "../frame/FrameContext";
import { NothingWaiting } from "../requests/NothingWaiting";
import { RequestsPage } from "../requests/RequestsPage";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar, ToolbarDivider } from "../Toolbar";
import { DocumentDetail } from "./DocumentDetail";

/** The documents the families have sent and this person reviews. */
export function DocumentsPage() {
  const t = useTexts();
  const { refreshSummary } = useFrame();
  const [inbox, reload] = useResource(documents.inbox);
  const [section, setSection] = useState(EVERY);
  const [type, setType] = useState(EVERY);
  const queue = useQueue(REQUEST_AREAS.documents, inbox.status === "ready" ? inbox.data : [], () => {
    reload();
    refreshSummary();
  });
  const sections = choicesOf(queue.waiting.map(({ member }) => member.section));
  const types = choicesOf(queue.waiting.map(({ documentType }) => documentType));
  const [bySection, byType] = [inUse(section, sections), inUse(type, types)];
  const shown = queue.waiting.filter(
    ({ member, documentType }) =>
      (bySection === EVERY || member.section?.id === bySection) && (byType === EVERY || documentType.id === byType),
  );
  const choose = (set: (id: string) => void) => (id: string) => {
    set(id);
    queue.open(undefined);
  };

  return (
    <RequestsPage area="documents" outcome={queue.outcome}>
      <ResourceView
        resource={inbox}
        onRetry={reload}
        empty={{
          when: () => queue.waiting.length === 0 && !queue.openId,
          show: <NothingWaiting text={t("documents.empty")} />,
        }}
      >
        {() => (
          <div className="flex flex-col gap-6 desktop:gap-4">
            {(sections.length > 1 || types.length > 1) && (
              <Toolbar>
                <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={bySection} onChange={choose(setSection)} />
                {sections.length > 1 && types.length > 1 && <ToolbarDivider />}
                <ChoiceFilter label={t("documents.type")} every={t("documents.everyType")} choices={types} value={byType} onChange={choose(setType)} />
              </Toolbar>
            )}
            <DocumentsTray items={shown} openId={queue.openId} onOpen={queue.open}>
              {queue.openId && (
                <DocumentDetail id={queue.openId} onSettled={(id, text) => queue.settle(id, text, shown.map((one) => one.id))} />
              )}
            </DocumentsTray>
          </div>
        )}
      </ResourceView>
    </RequestsPage>
  );
}

interface DocumentsTrayProps {
  items: readonly ReviewSummary[];
  openId: string | undefined;
  onOpen: (id: string | undefined) => void;
  children: React.ReactNode;
}

function DocumentsTray({ items, children, ...tray }: DocumentsTrayProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const row = ({ id, member, documentType, submittedAt, replacesCurrent }: ReviewSummary): TrayItem => ({
    id,
    title: `${member.name} ${member.surnames}`,
    subtitle: [member.section?.name, documentType.name].filter(Boolean).join(" · "),
    when: shortDate(submittedAt, timeZone, locale),
    marks: [{ kind: "note", label: t(replacesCurrent ? "documents.replaces" : "documents.first") }],
  });
  return (
    <ReviewTray label={t("documents.list")} groups={[{ id: EVERY, items: items.map(row) }]} {...tray}>
      {children}
    </ReviewTray>
  );
}
