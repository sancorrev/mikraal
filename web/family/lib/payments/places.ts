/** Where the payments are. Only opaque ids in the address, never an amount, a title nor a name. */
export const PAYMENTS = "/pagos";
export const paymentPlace = (id: string) => `${PAYMENTS}/${encodeURIComponent(id)}`;
/** «All that is left» goes in the address, so that going back finds it chosen. */
const ALL = "?todo=1";
export const choicePlace = (id: string, all: boolean) => `${paymentPlace(id)}${all ? ALL : ""}`;
export const proofPlace = (id: string, all = false) => `${paymentPlace(id)}/justificante${all ? ALL : ""}`;
/** What came in the address of one of those pages. */
export const isForAll = (query: Record<string, string | string[] | undefined>) => query.todo === "1";
