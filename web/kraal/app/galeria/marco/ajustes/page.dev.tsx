"use client";

import { ResourceView } from "@/components/states/ResourceView";
import { ApiError } from "@/lib/api/errors";
import { KraalPage } from "@/components/frame/KraalPage";
import { Card } from "@/components/ui/card";

/** A screen that asks for the second factor. */
export default function SampleSettingsPage() {
  return (
    <KraalPage title="Ajustes del grupo">
      <Card>
        <ResourceView resource={{ status: "failed", problem: new ApiError("second-factor-required", 403) }} onRetry={() => {}}>{() => null}</ResourceView>
      </Card>
    </KraalPage>
  );
}
