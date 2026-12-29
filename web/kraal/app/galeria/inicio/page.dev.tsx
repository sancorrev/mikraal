"use client";

import { KraalFrame } from "@/components/frame/KraalFrame";
import { ROUTES } from "@/lib/navigation/routes";
import { workspaceSource } from "@/lib/workspace";
import { HomeProposal } from "../HomeProposal";

/** The proposal for the first screen, in the real frame and with what the API already gives. Not in use yet (S390). */
export default function HomeProposalPage() {
  return (
    <KraalFrame source={workspaceSource} routes={ROUTES}>
      <HomeProposal />
    </KraalFrame>
  );
}
