"use client";

import type { Resource } from "@/lib/resource";
import { settings } from "@/lib/settings";
import type { GroupSettings } from "@/lib/settings/types";
import { useResource } from "@/lib/use-resource";
import { managesFamilies } from "@/lib/workspace/offers";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { useTexts } from "../Texts";
import { KeyFigures } from "./KeyFigures";
import { NextActivities } from "./NextActivities";
import { PaymentsPanel } from "./PaymentsPanel";
import { PlacesPanel } from "./PlacesPanel";
import { RequestsPanel } from "./RequestsPanel";
import { ReviewPanel } from "./ReviewPanel";
import { Shortcuts } from "./Shortcuts";

/** How the group is at a glance: what waits for an answer, how full it is and how its open review goes. */
export function Dashboard() {
  const { workspace } = useFrame();
  return workspace.destinations.includes("settings") ? <WithPlaces /> : <Board />;
}

/** Only whoever changes the places of the group is given them by the server. */
function WithPlaces() {
  const [places, reload] = useResource(settings.current);
  return <Board places={{ resource: places, reload }} />;
}

interface BoardProps {
  places?: { resource: Resource<GroupSettings>; reload: () => void };
}

function Board({ places }: BoardProps) {
  const t = useTexts();
  const { workspace } = useFrame();
  const manages = managesFamilies(workspace);
  return (
    <KraalPage title={t("home.title")}>
      <KeyFigures places={places?.resource} />
      <div className="@container">
        <div className="grid items-start gap-5 desktop:gap-4 @min-[60rem]:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4">
            {workspace.destinations.includes("activities") && <NextActivities />}
            <RequestsPanel />
            {places && <PlacesPanel places={places.resource} onRetry={places.reload} />}
          </div>
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4">
            {workspace.destinations.includes("payments") && <PaymentsPanel />}
            {manages && <ReviewPanel />}
            <Shortcuts manages={manages} />
          </div>
        </div>
      </div>
    </KraalPage>
  );
}
