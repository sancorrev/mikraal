import type { Resource } from "./resource";
import type { Summary } from "./workspace/types";

/** What the bell says before opening it. `unknown`: something could not be checked, so it never says «nothing». */
export type BellState = { state: "unknown" } | { state: "none" } | { state: "some"; count: number };

export function bellState(summary: Resource<Summary>): BellState {
  if (summary.status !== "ready") return { state: "unknown" };
  const count = summary.data.areas.reduce((sum, area) => sum + area.count, 0);
  if (count > 0) return { state: "some", count };
  return { state: summary.data.complete ? "none" : "unknown" };
}
