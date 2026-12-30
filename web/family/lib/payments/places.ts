/** Where the payments are. Only opaque ids in the address, never an amount, a title nor a name. */
export const PAYMENTS = "/pagos";
export const paymentPlace = (id: string) => `${PAYMENTS}/${encodeURIComponent(id)}`;
export const proofPlace = (id: string) => `${paymentPlace(id)}/justificante`;
