"use client";

import { shortDate } from "@mikraal/common/formats";
import { useState } from "react";
import { documents } from "@/lib/documents";
import type { ReviewSummary } from "@/lib/documents/types";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { useQueue } from "@/lib/requests/use-queue";
import { useResource } from "@/lib/use-resource";
import { FilterChips } from "../FilterChips";
import { useFrame } from "../frame/FrameContext";
import { NothingWaiting } from "../requests/NothingWaiting";
import { RequestsPage } from "../requests/RequestsPage";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { DocumentDetail } from "./DocumentDetail";

const EVERY = "all";
interface Choice {
  id: string;
  name: string;
}
/** Each one once, in the order they appear. */
const choicesOf = (items: readonly (Choice | undefined)[]) =>
  [...new Map(items.flatMap((item) => (item ? [[item.id, item] as const] : []))).values()];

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
  // What was filtered by may have run out: then everything is seen again.
  const inUse = (value: string, choices: readonly Choice[]) => (choices.some(({ id }) => id === value) ? value : EVERY);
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
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3 empty:hidden">
              <Filter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={bySection} onChange={choose(setSection)} />
              <Filter label={t("documents.type")} every={t("documents.everyType")} choices={types} value={byType} onChange={choose(setType)} />
            </div>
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

interface FilterProps {
  label: string;
  every: string;
  choices: readonly Choice[];
  value: string;
  onChange: (id: string) => void;
}

function Filter({ label, every, choices, value, onChange }: FilterProps) {
  if (choices.length < 2) return null;
  const options = [{ id: EVERY, label: every }, ...choices.map(({ id, name }) => ({ id, label: name }))];
  return <FilterChips label={label} options={options} value={value} onChange={onChange} />;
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
