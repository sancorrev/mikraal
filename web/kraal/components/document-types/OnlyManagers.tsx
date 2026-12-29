"use client";

import { ApiError } from "@/lib/api/errors";
import { managesFamilies } from "@/lib/workspace/offers";
import { useFrame } from "../frame/FrameContext";
import { ProblemState } from "../states/ProblemState";
import { Card } from "../ui/card";

const FORBIDDEN = new ApiError("forbidden", 403);

/** A page for whoever manages families and documents. The rest are told so, without asking the server for anything. */
export function OnlyManagers({ children }: { children: React.ReactNode }) {
  const { workspace } = useFrame();
  if (managesFamilies(workspace)) return children;
  return (
    <Card>
      <ProblemState problem={FORBIDDEN} onRetry={() => location.reload()} />
    </Card>
  );
}
