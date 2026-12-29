import type { AppState, RosterMember } from "./types";

/** Whether the family can be reached through the app: everybody, somebody, invited or nobody. */
export type AppAccess = "all" | "some" | "invited" | "none";

/** Of an adult it is their own account that counts, and of a child, those of their guardians. */
export function appAccess({ adult, holder, guardians }: Pick<RosterMember, "adult" | "holder" | "guardians">): AppAccess {
  const states: AppState[] = adult && holder ? [holder.appState] : guardians.map(({ appState }) => appState);
  if (states.length > 0 && states.every((state) => state === "active")) return "all";
  if (states.includes("active")) return "some";
  return states.includes("invitation-sent") ? "invited" : "none";
}
