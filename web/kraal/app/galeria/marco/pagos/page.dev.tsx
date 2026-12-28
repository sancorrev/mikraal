"use client";

import { LoadingState } from "@/components/states/LoadingState";
import { KraalPage } from "@/components/frame/KraalPage";
import { Card } from "@/components/ui/card";

/** A screen that is loading. */
export default function SamplePaymentsPage() {
  return (
    <KraalPage title="Pagos">
      <Card>
        <LoadingState />
      </Card>
    </KraalPage>
  );
}
