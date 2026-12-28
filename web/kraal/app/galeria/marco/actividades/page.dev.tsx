"use client";

import { ResourceView } from "@/components/states/ResourceView";
import { ApiError } from "@/lib/api/errors";
import { KraalPage } from "@/components/frame/KraalPage";
import { Card } from "@/components/ui/card";

/** A screen without connection. */
export default function SampleActivitiesPage() {
  return (
    <KraalPage title="Actividades">
      <Card>
        <ResourceView resource={{ status: "failed", problem: new ApiError("offline") }} onRetry={() => {}}>{() => null}</ResourceView>
      </Card>
    </KraalPage>
  );
}
