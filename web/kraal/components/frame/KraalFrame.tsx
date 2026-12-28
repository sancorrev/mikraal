"use client";

import { useMemo } from "react";
import { visibleDestinations, type Routes } from "@/lib/navigation/destinations";
import { useResource } from "@/lib/use-resource";
import type { Workspace, WorkspaceSource } from "@/lib/workspace/types";
import { LoadingState } from "../states/LoadingState";
import { ProblemState } from "../states/ProblemState";
import { useTexts } from "../Texts";
import { FrameProvider } from "./FrameContext";
import { Navigation } from "./Navigation";

interface KraalFrameProps {
  source: WorkspaceSource;
  /** The destinations that have a screen. */
  routes: Routes;
  children: React.ReactNode;
}

/** The frame of every page: it finds out who is working and where, and draws the navigation they can use. */
export function KraalFrame({ source, routes, children }: KraalFrameProps) {
  const [workspace, reload] = useResource(source.workspace);
  if (workspace.status === "ready") {
    return (
      <WorkingFrame workspace={workspace.data} source={source} routes={routes}>
        {children}
      </WorkingFrame>
    );
  }
  return (
    <main className="mx-auto max-w-reading-max p-4 desktop:py-16">
      {workspace.status === "loading" ? (
        <LoadingState />
      ) : (
        <ProblemState problem={workspace.problem} onRetry={reload} />
      )}
    </main>
  );
}

function WorkingFrame({ workspace, source, routes, children }: KraalFrameProps & { workspace: Workspace }) {
  const t = useTexts();
  const [summary] = useResource(source.summary);
  const frame = useMemo(
    () => ({ workspace, summary, destinations: visibleDestinations(routes, workspace.destinations) }),
    [workspace, summary, routes],
  );
  return (
    <FrameProvider value={frame}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:corner focus:bg-brand focus:p-4 focus:text-on-brand"
      >
        {t("common.skip")}
      </a>
      <div className="desktop:grid desktop:grid-cols-[var(--frame-sidebar)_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto bg-muted desktop:block">
          <Navigation />
        </aside>
        <div className="flex min-h-dvh min-w-0 flex-col">{children}</div>
      </div>
    </FrameProvider>
  );
}
