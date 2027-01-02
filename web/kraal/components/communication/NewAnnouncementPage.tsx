"use client";

import { board } from "@/lib/communication";
import { COMMUNICATION } from "@/lib/communication/routes";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { AnnouncementEditor } from "./AnnouncementEditor";

/** For whom this person writes. It comes with the list. */
export const loadWritesFor = async (signal: AbortSignal) => (await board.list({}, signal)).writesFor;

export function NewAnnouncementPage() {
  const t = useTexts();
  const [writesFor, reload] = useResource(loadWritesFor);
  return (
    <KraalPage title={t("board.new")} trail={[{ label: t("nav.communication"), href: COMMUNICATION }]}>
      <ResourceView resource={writesFor} onRetry={reload}>
        {(data) => <AnnouncementEditor writesFor={data} />}
      </ResourceView>
    </KraalPage>
  );
}
