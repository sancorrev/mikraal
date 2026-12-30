"use client";

import Link from "next/link";
import { useCallback } from "react";
import { activities } from "@/lib/activities";
import { isClosed } from "@/lib/activities/describe";
import { ACTIVITIES, activityHref } from "@/lib/activities/routes";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { Forbidden } from "../states/Forbidden";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { ActivityEditor } from "./ActivityEditor";
import { loadManagesFor } from "./NewActivityPage";

export function EditActivityPage({ id }: { id: string }) {
  const t = useTexts();
  const today = useToday();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [activity, managesFor] = await Promise.all([activities.one(id, signal), loadManagesFor(today, signal)]);
      return { activity, managesFor };
    },
    [id, today],
  );
  const [resource, reload] = useResource(load);
  const activity = resource.status === "ready" ? resource.data.activity : undefined;
  return (
    <KraalPage
      title={activity?.title ?? t("activities.activity")}
      trail={[{ label: t("nav.activities"), href: ACTIVITIES }]}
    >
      <ResourceView resource={resource} onRetry={reload}>
        {({ activity, managesFor }) => {
          if (!activity.canManage) return <Forbidden />;
          if (isClosed(activity, today)) return <Closed id={id} />;
          return <ActivityEditor managesFor={managesFor} loaded={activity} />;
        }}
      </ResourceView>
    </KraalPage>
  );
}

function Closed({ id }: { id: string }) {
  const t = useTexts();
  return (
    <Notice
      action={
        <Button asChild size="sm">
          <Link href={activityHref(id)}>{t("activities.see")}</Link>
        </Button>
      }
    >
      <p>{t("activities.closed")}</p>
    </Notice>
  );
}
