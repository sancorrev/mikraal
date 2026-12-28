"use client";

import { Mail } from "lucide-react";
import { StateMessage } from "@/components/states/StateMessage";
import { KraalPage } from "@/components/frame/KraalPage";
import { Card } from "@/components/ui/card";

/** A screen with nothing yet. */
export default function SampleFamiliesPage() {
  return (
    <KraalPage title="Familias">
      <Card>
        <StateMessage icon={Mail} title="Aún no hay familias" text="Al admitir la primera inscripción, aparecerán aquí sus tutores." />
      </Card>
    </KraalPage>
  );
}
