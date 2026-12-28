"use client";

import { Plus } from "lucide-react";
import { KraalPage } from "@/components/frame/KraalPage";
import { SampleRoster } from "../../SampleRoster";

export default function SampleRosterPage() {
  return (
    <KraalPage title="Censo" overline="Secretaría · Ronda 2026–27" action={{ label: "Añadir persona", icon: Plus, onSelect: () => {} }}>
      <SampleRoster initial={["m1", "m3", "m7"]} />
    </KraalPage>
  );
}
