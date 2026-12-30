"use client";

import { KraalFrame } from "@/components/frame/KraalFrame";
import { KraalPage } from "@/components/frame/KraalPage";
import { ROUTES } from "@/lib/navigation/routes";
import { workspaceSource } from "@/lib/workspace";
import { EVENTS, FEES } from "./board";
import { FeesPanel } from "./FeesPanel";
import { TEXTS } from "./texts";
import { UpcomingEvents } from "./UpcomingEvents";

/** The two panels the home is still waiting for, in the real frame (S390). */
export default function HomeProposalPage() {
  return (
    <KraalFrame source={workspaceSource} routes={ROUTES}>
      <KraalPage title={TEXTS.title}>
        <p className="text-small text-ink-soft">{TEXTS.invented}</p>
        <div className="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_20rem] desktop:gap-4">
          <UpcomingEvents events={EVENTS} />
          <FeesPanel fees={FEES} />
        </div>
      </KraalPage>
    </KraalFrame>
  );
}
