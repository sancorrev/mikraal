"use client";

import { FileText } from "lucide-react";
import { useCallback, useState } from "react";
import { board } from "@/lib/communication";
import { fileKind } from "@/lib/communication/describe";
import type { Announcement, Attachment } from "@/lib/communication/types";
import { useResource } from "@/lib/use-resource";
import { FileViewer } from "../documents/FileViewer";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** What goes with it. They are looked at here, one at a time. */
export function AttachmentsList({ id, attachments }: Pick<Announcement, "id" | "attachments">) {
  const t = useTexts();
  const locale = useTextsLocale();
  const [opened, setOpened] = useState<Attachment>();
  if (attachments.length === 0) return null;
  return (
    <>
      <ul className="flex flex-col divide-y divide-line border-t border-line">
        {attachments.map((file) => (
          <li key={file.id} className="flex items-center gap-3 py-2 last:pb-0">
            <FileText aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft" />
            <span className="min-w-0 flex-1 wrap-anywhere">
              <span className="block text-strong">{file.name}</span>
              <span className="text-small text-ink-soft">{fileKind(t, file, locale)}</span>
            </span>
            <Button size="sm" variant="ghost" aria-label={t("documents.open", { file: file.name })} onClick={() => setOpened(file)}>
              {t("board.files.open")}
            </Button>
          </li>
        ))}
      </ul>
      {opened && <Opened key={opened.id} announcementId={id} file={opened} onClose={() => setOpened(undefined)} />}
    </>
  );
}

function Opened({ announcementId, file, onClose }: { announcementId: string; file: Attachment; onClose: () => void }) {
  const [content, reload] = useResource(useCallback(() => board.open(announcementId, file.id), [announcementId, file.id]));
  return (
    <ResourceView resource={content} onRetry={reload}>
      {(data) => <FileViewer level={3} name={file.name} content={data} onClose={onClose} />}
    </ResourceView>
  );
}
