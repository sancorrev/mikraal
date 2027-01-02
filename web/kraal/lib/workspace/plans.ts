import type { Role } from "./types";

/** Who plans the rounds (S116). It only decides what is asked for and offered: the server decides again. */
export const plansRounds = (roles: readonly Role[]) => roles.some(({ role }) => role === "group_coordinator");
