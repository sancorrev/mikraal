/** What the contract admits as a page to come back to (`SignInStart.returnTo`): only a path, never a query. */
const RETURN = /^(\/[a-z0-9]+(-[a-z0-9]+)*)+$/;
const MAX_LENGTH = 200;
/** Where the provider sends people back to: it leads nowhere by itself. */
const ARRIVAL = "/entrando";

/** The page being looked at, to come back to it after signing in. The start page is where one arrives anyway. */
export const returnPath = (path: string): string | undefined =>
  path !== ARRIVAL && path.length <= MAX_LENGTH && RETURN.test(path) ? path : undefined;
