import { useSyncExternalStore } from "react";

/** Narrower than `--breakpoint-tablet`: a test looks after them being the same. */
export const TABLET_FROM = "768px";

const phone = () => window.matchMedia(`not all and (min-width: ${TABLET_FROM})`);

function subscribe(onChange: () => void) {
  const query = phone();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Only for what is another thing on a phone, and not the same with other sizes: those are the `tablet:` styles. The
 * server does not know the screen and answers that it is not one.
 */
export const useIsPhone = () => useSyncExternalStore(subscribe, () => phone().matches, () => false);
