import { ROUTES } from "../navigation/routes";

/** Where a withdrawal is handled, asked for by the family or not: the screen finds out. */
export const withdrawalHref = (memberId: string) => `${ROUTES.roster}/${memberId}/baja`;
