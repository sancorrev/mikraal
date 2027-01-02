import { ROUTES } from "../navigation/routes";

/** Where the next round and its renewal live, inside the roster. */
const RENEWAL = `${ROUTES.roster}/renovacion` as const;
export const NEW_ROUND = `${RENEWAL}/nueva` as const;
export const roundHref = (id: string) => `${RENEWAL}/${id}`;
export const roundDatesHref = (id: string) => `${roundHref(id)}/fechas`;
