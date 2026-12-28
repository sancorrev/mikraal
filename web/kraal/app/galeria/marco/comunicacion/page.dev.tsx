"use client";

import { ResourceView } from "@/components/states/ResourceView";
import { ApiError } from "@/lib/api/errors";
import { KraalPage } from "@/components/frame/KraalPage";
import { Card } from "@/components/ui/card";

/** A screen that could not be loaded. */
export default function SampleCommunicationPage() {
  return (
    <KraalPage title="Comunicación">
      <Card>
        <ResourceView resource={{ status: "failed", problem: new ApiError("internal-error", 500) }} onRetry={() => {}}>{() => null}</ResourceView>
      </Card>
    </KraalPage>
  );
}
