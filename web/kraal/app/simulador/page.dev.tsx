import { cookies } from "next/headers";
import { parsePersona, parseScenario, PERSONA_COOKIE, SCENARIO_COOKIE } from "@/lib/fake/simulation";
import { Simulator } from "./Simulator";

/** Controls of the fake data. Only a route in builds with fake data (`*.dev.tsx`). */
export default async function SimulatorPage() {
  const jar = await cookies();
  return (
    <Simulator
      initialPersona={parsePersona(jar.get(PERSONA_COOKIE)?.value)}
      initialScenario={parseScenario(jar.get(SCENARIO_COOKIE)?.value)}
    />
  );
}
