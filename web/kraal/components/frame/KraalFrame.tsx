"use client";

import { useMemo } from "react";
import { useSessionEnd } from "@/lib/access/use-session-end";
import { visibleDestinations, type Routes } from "@/lib/navigation/destinations";
import { useResource } from "@/lib/use-resource";
import { offeredDestinations } from "@/lib/workspace/offers";
import type { Entry, Workspace, WorkspaceSource } from "@/lib/workspace/types";
import { Door } from "../access/Door";
import { GroupChooser } from "../access/GroupChooser";
import { SessionGate } from "../access/SessionGate";
import { SignOutButton } from "../access/SignOutButton";
import { LoadingState } from "../states/LoadingState";
import { ProblemState } from "../states/ProblemState";
import { useTexts } from "../Texts";
import { DraftsProvider } from "./Drafts";
import { FrameProvider } from "./FrameContext";
import { Navigation } from "./Navigation";

interface KraalFrameProps {
  source: WorkspaceSource;
  /** The destinations that have a screen. */
  routes: Routes;
  children: React.ReactNode;
}

/**
 * The frame of every page: it finds out who is working and where, and draws the navigation they can use. When the
 * session is over, all of it goes, with whatever the pages had loaded or written, and the way in takes its place.
 */
export function KraalFrame(props: KraalFrameProps) {
  const end = useSessionEnd();
  return end ? <SessionGate end={end} /> : <OpenFrame {...props} />;
}

function OpenFrame({ source, routes, children }: KraalFrameProps) {
  const [entry, reload] = useResource(source.enter);
  if (entry.status === "ready") {
    if (entry.data.kind !== "working") return <ClosedDoor entry={entry.data} />;
    return (
      <WorkingFrame workspace={entry.data.workspace} source={source} routes={routes}>
        {children}
      </WorkingFrame>
    );
  }
  return (
    <main className="mx-auto max-w-reading-max p-4 desktop:py-16">
      {entry.status === "loading" ? <LoadingState /> : <ProblemState problem={entry.problem} onRetry={reload} />}
    </main>
  );
}

/** There is a session, but not one that can work with a group yet. */
function ClosedDoor({ entry }: { entry: Exclude<Entry, { kind: "working" }> }) {
  const t = useTexts();
  return (
    <Door title={t(`access.${entry.kind}.title`)} text={t(`access.${entry.kind}.text`)}>
      {entry.kind === "choose-group" ? (
        <GroupChooser groups={entry.groups} size="door" />
      ) : (
        <SignOutButton scope="here" variant="primary" size="door" />
      )}
    </Door>
  );
}

function WorkingFrame({ workspace, source, routes, children }: KraalFrameProps & { workspace: Workspace }) {
  const t = useTexts();
  const [summary, refreshSummary] = useResource(source.summary);
  const frame = useMemo(
    () => ({ workspace, summary, refreshSummary, destinations: visibleDestinations(routes, offeredDestinations(workspace)) }),
    [workspace, summary, refreshSummary, routes],
  );
  return (
    <FrameProvider value={frame}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-brand focus:p-4 focus:text-on-brand"
      >
        {t("common.skip")}
      </a>
      <div className="desktop:grid desktop:grid-cols-[var(--frame-sidebar)_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line desktop:block">
          <Navigation />
        </aside>
        <div className="flex min-h-dvh min-w-0 flex-col">
          <DraftsProvider>{children}</DraftsProvider>
        </div>
      </div>
    </FrameProvider>
  );
}
