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
    /** The role as people read it, «Coordinación de grupo»: the group's sections have their own names. */
    role?: string;
  };
  /** Ids of the destinations this person may open. Decided by the server. */
  destinations: readonly string[];
}

export type Summary = Schemas["KraalSummary"];

/** Where the frame gets its data. The screens depend on this, not on the API. */
export interface WorkspaceSource {
  workspace(signal: AbortSignal): Promise<Workspace>;
  /** What is waiting for a decision of this person. */
  summary(signal: AbortSignal): Promise<Summary>;
}
