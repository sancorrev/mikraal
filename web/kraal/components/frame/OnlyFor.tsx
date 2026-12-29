"use client";

import { ApiError } from "@/lib/api/errors";
import type { DestinationId } from "@/lib/navigation/destinations";
import { ProblemState } from "../states/ProblemState";
import { Card } from "../ui/card";
import { useFrame } from "./FrameContext";

const FORBIDDEN = new ApiError("forbidden", 403);

interface OnlyForProps {
  /** The destination the server gives to whoever can use the page. */
  destination: DestinationId;
  children: React.ReactNode;
}

/** A page for some. The rest are told so, without asking the server for anything. */
export function OnlyFor({ destination, children }: OnlyForProps) {
  const { workspace } = useFrame();
  if (workspace.destinations.includes(destination)) return children;
  return (
    <Card>
      <ProblemState problem={FORBIDDEN} onRetry={() => location.reload()} />
    </Card>
  );
}
