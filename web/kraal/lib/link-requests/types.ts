import type { Schemas } from "../api/client";

/** «Ya estoy en este grupo»: what somebody has written. That they say it proves nothing. */
export type LinkRequest = Schemas["LinkRequests"]["requests"][number];

export interface LinkRequestDesk {
  inbox(signal: AbortSignal): Promise<LinkRequest[]>;
  /** It leaves the list. The family is told nothing. */
  close(id: string): Promise<unknown>;
}
