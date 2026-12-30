import type { Schemas } from "../api/client";

export interface GroupChoice {
  id: string;
  name: string;
}

/** Who is working, in which group and what the server lets them reach: what the frame needs to be drawn. */
export interface Workspace {
  group: GroupChoice & {
    /** The group's own, for every date with a time: there are groups in the Canaries. */
    timeZone: string;
    /** Name of the open round, «2026–27». */
    round?: string;
  };
  person: {
    /** Their account, to tell their own decisions from other people's. */
    accountId: string;
    name: string;
    /** To greet them. Missing while the account has none. */
    givenName?: string;
    /** Their current positions, as codes: the frame writes the text. */
    roles: readonly Role[];
  };
  /** Ids of the destinations this person may open. Decided by the server. */
  destinations: readonly string[];
  /** The groups where they have a position. With one, there is nothing to change. */
  groups: readonly GroupChoice[];
}

/** What there is behind the door for this session: the group's work, or what is missing to get to it. */
export type Entry =
  | { kind: "working"; workspace: Workspace }
  /** A position in some group, but the session came in without the second factor. */
  | { kind: "second-factor" }
  | { kind: "choose-group"; groups: readonly GroupChoice[] }
  /** An account with no position anywhere: a family's. Nothing else is said. */
  | { kind: "not-kraal" };

export type Role = Schemas["WorkspaceRole"];
export type Summary = Schemas["KraalSummary"];

/** Where the frame gets its data. The screens depend on this, not on the API. */
export interface WorkspaceSource {
  enter(signal: AbortSignal): Promise<Entry>;
  /** What is waiting for a decision of this person. */
  summary(signal: AbortSignal): Promise<Summary>;
}
