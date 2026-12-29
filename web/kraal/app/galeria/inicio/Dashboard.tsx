"use client";

import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { managesFamilies } from "@/lib/workspace/offers";
import { boardOf } from "./board";
import { FeesPanel } from "./FeesPanel";
import { KeyFigures } from "./KeyFigures";
import { PlacesPanel } from "./PlacesPanel";
import { Requests } from "./Requests";
import { Reviews } from "./Reviews";
import { Shortcuts } from "./Shortcuts";
import { TEXTS } from "./texts";
import { UpcomingEvents } from "./UpcomingEvents";

/** How the group is at a glance: its figures, what comes next, what waits for an answer and what is owed. */
export function Dashboard() {
  const { workspace, destinations } = useFrame();
  const board = boardOf(workspace.person.roles);
  const { events, fees, settled, places } = board;
  const manages = managesFamilies(workspace);
  return (
    <KraalPage title={TEXTS.title}>
      <KeyFigures board={board} />
      <div className="@container">
        <div className="grid items-start gap-5 desktop:gap-4 @min-[60rem]:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4">
            <UpcomingEvents events={events} />
            {settled && <Requests settled={settled} />}
            <div className="grid items-start gap-5 desktop:gap-4 @min-[44rem]:grid-cols-2">
              {places && <PlacesPanel places={places} />}
              {manages && <Reviews />}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4">
            {fees && <FeesPanel fees={fees} />}
            {destinations.length > 0 && <Shortcuts manages={manages} />}
          </div>
        </div>
      </div>
      <p className="text-small text-ink-soft">{TEXTS.invented}</p>
    </KraalPage>
  );
}
