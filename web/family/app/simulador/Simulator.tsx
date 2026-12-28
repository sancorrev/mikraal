"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { OptionGroup } from "@/components/controls";
import { Button, Headline, Subtitle } from "@/components/ui";
import { access } from "@/lib/access";
import { FAKE_CODE, parseScenario, SCENARIO_COOKIE, SCENARIOS, type Scenario } from "@/lib/fake/scenario";

const LABELS: Record<Scenario, string> = {
  normal: "Normal",
  lento: "Lento (2,5 s)",
  error: "Falla",
  "sin-conexion": "Sin conexión",
};

/** A tool for trying the screens, in Spanish because only the team sees it. Not a designed screen. */
export function Simulator() {
  const router = useRouter();
  const [scenario, setScenario] = useState<Scenario>(() =>
    typeof document === "undefined" ? "normal" : parseScenario(document.cookie.match(new RegExp(`${SCENARIO_COOKIE}=([^;]*)`))?.[1]),
  );
  const choose = (value: Scenario) => {
    document.cookie = `${SCENARIO_COOKIE}=${value}; Path=/; SameSite=Lax`;
    setScenario(value);
  };
  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 20, padding: "calc(24px + env(safe-area-inset-top)) 24px 48px" }}>
      <Headline>Datos de prueba</Headline>
      <Subtitle>
        La app usa datos inventados. El código del correo es <strong>{FAKE_CODE}</strong>. Cuenta de ejemplo:
        carla.molina@example.com, con cualquier contraseña.
      </Subtitle>
      <span id="escenario" style={{ fontWeight: 600 }}>Cómo responde</span>
      <OptionGroup labelledBy="escenario" options={SCENARIOS.map((v) => ({ value: v, label: LABELS[v] }))} value={scenario} onChange={choose} />
      {/* There is no designed place to close the session yet: here, to try it (it also erases the drafts). */}
      <Button kind="quiet" onClick={() => void access.signOut().finally(() => router.push("/"))}>Cerrar sesión</Button>
    </main>
  );
}
