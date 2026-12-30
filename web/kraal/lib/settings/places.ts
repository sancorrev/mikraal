import type { GroupSettings } from "./types";

/** The members of the open round: each one takes a place in one section. */
export const membersIn = ({ sections }: Pick<GroupSettings, "sections">): number => sections.reduce((sum, { taken }) => sum + taken, 0);
