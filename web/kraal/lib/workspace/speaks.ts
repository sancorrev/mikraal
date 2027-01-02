import type { Role } from "./types";

/**
 * Which parts of «Comunicación» somebody has, from the positions the server gives: the contract does not say it before
 * asking (S147, S168). It only decides what is offered: the server decides again.
 */
const WRITES_ON_BOARD: readonly Role["role"][] = ["group_coordinator", "secretary", "section_coordinator"];
const READS_NOTICES: readonly Role["role"][] = ["group_coordinator", "section_coordinator", "scouter"];
const SENDS_NOTICES: readonly Role["role"][] = ["section_coordinator", "scouter"];

const isSome = (positions: readonly Role["role"][]) => (roles: readonly Role[]) => roles.some(({ role }) => positions.includes(role));
export const writesOnBoard = isSome(WRITES_ON_BOARD);
export const readsNotices = isSome(READS_NOTICES);
export const sendsNotices = isSome(SENDS_NOTICES);
