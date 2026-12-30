/** How the fake data behaves, chosen at /simulador and kept in cookies with no personal data. */
export const SCENARIOS = [
  "normal",
  "slow",
  "error",
  "offline",
  "signed-out",
  "session-ended",
  "no-second-factor",
  "family-account",
  "several-groups",
  /** Another person decides everything just before. */
  "overtaken",
  /** mikraal has not checked the group. */
  "unverified-group",
  /** The treasury has nothing set up yet. */
  "no-account",
  /** It has been too long since they identified themselves to change the account. */
  "sign-in-again",
  /** A position with nothing to do in the web yet. */
  "no-destinations",
] as const;
export type Scenario = (typeof SCENARIOS)[number];
export const SCENARIO_COOKIE = "mikraal-kraal-scenario";

/** Who is working. Each one sees different destinations, as the server will decide. */
export const PERSONAS = ["group-coordinator", "section-coordinator", "secretary", "treasurer", "scouter"] as const;
export type PersonaId = (typeof PERSONAS)[number];
export const PERSONA_COOKIE = "mikraal-kraal-persona";

const oneOf = <T extends string>(options: readonly T[], value: string | undefined): T =>
  options.find((o) => o === value) ?? options[0]!;

export const parseScenario = (value: string | undefined) => oneOf(SCENARIOS, value);
export const parsePersona = (value: string | undefined) => oneOf(PERSONAS, value);

/** The value of a cookie in `document.cookie`. */
export const readCookie = (cookies: string, name: string) =>
  cookies
    .split("; ")
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
