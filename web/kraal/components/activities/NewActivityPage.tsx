"use client";

import { useCallback } from "react";
import { activities } from "@/lib/activities";
import { prepares } from "@/lib/activities/describe";
import { ACTIVITIES } from "@/lib/activities/routes";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { Forbidden } from "../states/Forbidden";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { ActivityEditor } from "./ActivityEditor";

/** For whom this person prepares activities. It comes with the list, whatever the days. */
export const loadManagesFor = async (today: string, signal: AbortSignal) => (await activities.list({ from: today, to: today }, signal)).managesFor;

export function NewActivityPage() {
  const t = useTexts();
  const today = useToday();
  const [managesFor, reload] = useResource(useCallback((signal: AbortSignal) => loadManagesFor(today, signal), [today]));
  return (
    <KraalPage title={t("activities.new")} trail={[{ label: t("nav.activities"), href: ACTIVITIES }]}>
      <ResourceView resource={managesFor} onRetry={reload}>
        {(data) => (prepares(data) ? <ActivityEditor managesFor={data} /> : <Forbidden />)}
      </ResourceView>
    </KraalPage>
  );
}
