/**
 * How the fake data behaves, chosen at /simulador and kept in a cookie with no personal data.
 * - normal: answers after a short pause.
 * - lento: answers after 2.5 s, to see the loading states.
 * - error: every call fails with a server error.
 * - sin-conexion: calls fail as if there were no connection (decided in the browser).
 */
export const SCENARIOS = ["normal", "lento", "error", "sin-conexion"] as const;
export type Scenario = (typeof SCENARIOS)[number];
export const SCENARIO_COOKIE = "mikraal-simulacion";

export function parseScenario(value: string | undefined): Scenario {
  return (SCENARIOS as readonly string[]).includes(value ?? "") ? (value as Scenario) : "normal";
}

/** The verification code the fake email "sends". Invented. */
export const FAKE_CODE = "482913";
