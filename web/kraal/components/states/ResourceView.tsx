"use client";

import type { ApiError } from "@/lib/api/errors";
import { errorKey } from "@/lib/i18n";
import type { Resource } from "@/lib/resource";
import { Notice } from "../Notice";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { LoadingState } from "./LoadingState";
import { ProblemState } from "./ProblemState";

interface ResourceViewProps<T> {
  resource: Resource<T>;
  onRetry: () => void;
  /** What to show instead, when there is nothing. */
  empty?: { when: (data: T) => boolean; show: React.ReactNode };
  children: (data: T) => React.ReactNode;
}

/** The states every screen shares: loading, content, empty, error and no connection. */
export function ResourceView<T>({ resource, onRetry, empty, children }: ResourceViewProps<T>) {
  if (resource.status === "loading") return <LoadingState />;
  if (resource.status === "failed") return <ProblemState problem={resource.problem} onRetry={onRetry} />;
  return (
    <>
      {resource.problem && <StaleNotice problem={resource.problem} onRetry={onRetry} />}
      {empty?.when(resource.data) ? empty.show : children(resource.data)}
    </>
  );
}

/** Refreshing failed: what was loaded stays, and it is said that it may be old. */
function StaleNotice({ problem, onRetry }: { problem: ApiError; onRetry: () => void }) {
  const t = useTexts();
  return (
    <div className="mb-4">
      <Notice
        role="status"
        tone="attention"
        action={
          <Button size="sm" onClick={onRetry}>
            {t("common.retry")}
          </Button>
        }
      >
        <p>
          {t(errorKey(problem))} {t("problem.stale")}
        </p>
      </Notice>
    </div>
  );
}
