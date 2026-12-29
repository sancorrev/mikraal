import { ROUTES } from "../navigation/routes";

/** Where the reviews live, inside the roster. */
export const PERIODS = `${ROUTES.roster}/revisiones` as const;
export const NEW_PERIOD = `${PERIODS}/nueva` as const;
export const periodHref = (id: string) => `${PERIODS}/${id}`;
