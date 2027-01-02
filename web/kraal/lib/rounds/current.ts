import type { Summary } from "../workspace/types";
import type { Round } from "./types";

/** What the roster says of the next round: that it is being renewed, that it is still to be opened or that there is none. */
export type NextRound = { is: "renewing" | "prepared"; round: Round } | { is: "missing"; /** The one that started with families still to finish. */ running?: Round };

export function nextRoundOf(all: readonly Round[], today: string): NextRound {
  const planned = all.filter(({ status }) => status === "planned").sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  const renewing = planned.find(({ renewalOpenedAt }) => renewalOpenedAt);
  if (renewing) return { is: "renewing", round: renewing };
  const running = all.find(({ status, renewalOpenedAt }) => status === "open" && renewalOpenedAt);
  if (running?.renewalDeadline && running.renewalDeadline >= today) return { is: "renewing", round: running };
  return planned[0] ? { is: "prepared", round: planned[0] } : { is: "missing", running };
}

/** For whoever handles who leaves and does not plan the rounds: the summary says which renewal is open. */
export function renewalInSummary({ areas }: Summary): { roundId: string; notContinuing: number } | undefined {
  const area = areas.find(({ key }) => key === "renewal-not-continuing");
  const roundId = area?.inbox.filter.roundId;
  return area && roundId ? { roundId, notContinuing: area.count } : undefined;
}
