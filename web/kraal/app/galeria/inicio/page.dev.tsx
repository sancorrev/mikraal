"use client";

import { KraalFrame } from "@/components/frame/KraalFrame";
import { ROUTES } from "@/lib/navigation/routes";
import { workspaceSource } from "@/lib/workspace";
import { Dashboard } from "./Dashboard";

/** The proposal for the first screen, in the real frame. Not in use yet (S390). */
export default function HomeProposalPage() {
  return (
    <KraalFrame source={workspaceSource} routes={ROUTES}>
      <Dashboard />
    </KraalFrame>
  );
}
