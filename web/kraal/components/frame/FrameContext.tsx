"use client";

import { createContext, useContext } from "react";
import type { Destination } from "@/lib/navigation/destinations";
import type { Resource } from "@/lib/resource";
import type { Summary, Workspace } from "@/lib/workspace/types";

interface FrameData {
  workspace: Workspace;
  destinations: readonly Destination[];
  summary: Resource<Summary>;
  /** After deciding something: the counters are only asked for when the person has done something. */
  refreshSummary: () => void;
}

const FrameContext = createContext<FrameData | undefined>(undefined);

export const FrameProvider = FrameContext;

export function useFrame(): FrameData {
  const frame = useContext(FrameContext);
  if (!frame) throw new Error("A page of the kraal has to be inside KraalFrame.");
  return frame;
}
