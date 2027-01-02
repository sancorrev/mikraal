"use client";

import Link from "next/link";
import { useCallback } from "react";
import { board } from "@/lib/communication";
import { announcementHref, COMMUNICATION } from "@/lib/communication/routes";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { AnnouncementEditor } from "./AnnouncementEditor";
import { loadWritesFor } from "./NewAnnouncementPage";

export function EditAnnouncementPage({ id }: { id: string }) {
  const t = useTexts();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [{ announcement }, writesFor] = await Promise.all([board.one(id, signal), loadWritesFor(signal)]);
      return { announcement, writesFor };
    },
    [id],
  );
  const [resource, reload] = useResource(load);
  return (
    <KraalPage title={resource.status === "ready" ? resource.data.announcement.title : t("board.announcement")} trail={[{ label: t("nav.communication"), href: COMMUNICATION }]}>
      <ResourceView resource={resource} onRetry={reload}>
        {({ announcement, writesFor }) =>
          announcement.status === "withdrawn" ? (
            <Notice
              action={
                <Button asChild size="sm">
                  <Link href={announcementHref(id)}>{t("board.see")}</Link>
                </Button>
              }
            >
              <p>{t("errors.announcement-withdrawn")}</p>
            </Notice>
          ) : (
            <AnnouncementEditor writesFor={writesFor} loaded={announcement} />
          )
        }
      </ResourceView>
    </KraalPage>
  );
}
