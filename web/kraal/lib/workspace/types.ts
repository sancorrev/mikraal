import type { Schemas } from "../api/client";

/** Who is working, in which group and what the server lets them reach: what the frame needs to be drawn. */
export interface Workspace {
  group: {
    name: string;
    /** Name of the open round, «2026–27». */
    round?: string;
  };
  person: {
    name: string;
    /** Their current positions, as codes: the frame writes the text. */
    roles: readonly Role[];
  };
  /** Ids of the destinations this person may open. Decided by the server. */
  destinations: readonly string[];
}

export type Role = Schemas["WorkspaceRole"];
export type Summary = Schemas["KraalSummary"];

/** Where the frame gets its data. The screens depend on this, not on the API. */
export interface WorkspaceSource {
  workspace(signal: AbortSignal): Promise<Workspace>;
  /** What is waiting for a decision of this person. */
  summary(signal: AbortSignal): Promise<Summary>;
}
