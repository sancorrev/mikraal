"use client";

import type { DestinationId } from "@/lib/navigation/destinations";
import { Forbidden } from "../states/Forbidden";
import { useFrame } from "./FrameContext";

interface OnlyForProps {
  /** The destination the server gives to whoever can use the page. */
  destination: DestinationId;
  children: React.ReactNode;
}

/** A page for some. The rest are told so, without asking the server for anything. */
export function OnlyFor({ destination, children }: OnlyForProps) {
  const { workspace } = useFrame();
  return workspace.destinations.includes(destination) ? children : <Forbidden />;
}
