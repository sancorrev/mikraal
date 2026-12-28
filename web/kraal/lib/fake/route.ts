import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FAKE_DATA } from "../config";
import { simulatedProblem } from "./server";
import { parsePersona, parseScenario, PERSONA_COOKIE, SCENARIO_COOKIE, type PersonaId, type Scenario } from "./simulation";

const NO_STORE = { "Cache-Control": "no-store" };

const problem = (status: number, code: string) =>
  NextResponse.json({ status, code }, { status, headers: { ...NO_STORE, "Content-Type": "application/problem+json" } });

/** A read of the fake server. Without fake data it does not exist (404). Never logs requests or answers. */
export function fakeRead(answer: (persona: PersonaId, scenario: Scenario) => unknown) {
  return async (request: Request): Promise<NextResponse> => {
    if (!FAKE_DATA) return problem(404, "not-found");
    const jar = await cookies();
    const scenario = parseScenario(jar.get(SCENARIO_COOKIE)?.value);
    await new Promise((r) => setTimeout(r, scenario === "slow" ? 2500 : 150));
    const failure = simulatedProblem(scenario, new URL(request.url).pathname);
    if (failure) return problem(failure.status, failure.code);
    return NextResponse.json(answer(parsePersona(jar.get(PERSONA_COOKIE)?.value), scenario), { headers: NO_STORE });
  };
}
