import type { Schemas } from "../api/client";
import { FAKE_GROUP, FAKE_PEOPLE } from "./people";
import type { PersonaId, Scenario } from "./simulation";

/** What the fake server answers. Typed with the contract, so a field that is not in it does not compile. */

export function account(persona: PersonaId): Schemas["Account"] {
  const { name, surnames, email } = FAKE_PEOPLE[persona];
  return {
    id: "0193f1a0-0000-7000-8000-00000000a001",
    email,
    name,
    surnames,
    language: "es-ES",
    dataComplete: true,
    terms: { version: "BORRADOR-1", acceptedAt: "2026-09-10T18:00:00Z" },
    version: 1,
  };
}

export function workspace(persona: PersonaId): Schemas["KraalWorkspace"] {
  const { roles, destinations } = FAKE_PEOPLE[persona];
  const { id, name, timeZone, round } = FAKE_GROUP;
  return { group: { id, name, timeZone }, round, roles: [...roles], destinations: [...destinations] };
}

export function summary(persona: PersonaId): Schemas["KraalSummary"] {
  return {
    areas: [...FAKE_PEOPLE[persona].areas],
    complete: true,
    unavailable: [],
    generatedAt: new Date().toISOString(),
  };
}

/** The problem the scenario answers with instead, if any: its status and its `code` of the contract. */
export function simulatedProblem(scenario: Scenario, path: string): { status: number; code: string } | undefined {
  if (scenario === "error") return { status: 500, code: "internal-error" };
  if (scenario === "signed-out") return { status: 401, code: "unauthenticated" };
  if (scenario === "no-second-factor" && path.includes("/v1/kraal/")) return { status: 403, code: "second-factor-required" };
  if (scenario === "no-group" && path.includes("/v1/kraal/")) return { status: 403, code: "not-linked-to-group" };
  return undefined;
}
