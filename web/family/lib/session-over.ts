import { groupPlace, refOf } from "./groups/place";
import { ApiError } from "./http";

/** Why the person is asked to sign in, in the address of /entrar. Nothing personal. */
export type SignInReason = "sesion" | "fallo" | "no-disponible";

/** /entrar, saying why and which page to come back to. The server checks that page before using it. */
export function signInAddress(reason?: SignInReason, returnTo?: string) {
  const query = new URLSearchParams();
  if (reason) query.set("motivo", reason);
  if (returnTo) query.set("volver", returnTo);
  return query.size ? `/entrar?${query}` : "/entrar";
}

/** The page being looked at, as one to come back to: only a path. «Pedir plaza» carries the group apart. */
export function herePath() {
  const group = location.pathname === "/solicitud/nueva" ? refOf(new URLSearchParams(location.search)) : undefined;
  return group ? groupPlace(group) : location.pathname;
}

/**
 * A call that needs the session. If it is over (it expired, or was closed from another device), it takes the person to
 * sign in, saying so. The draft stays on the device: they find it when they come back.
 */
export async function orSignIn<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) location.replace(signInAddress("sesion", herePath()));
    throw e;
  }
}
