import { PAYMENTS } from "../payments/places";

/** Inside the payments: what is ordered is paid there. Only opaque ids in the address. */
export const formPlace = (id: string) => `${PAYMENTS}/pedidos/${encodeURIComponent(id)}`;
export const orderingPlace = (formId: string, memberId: string) => `${formPlace(formId)}/pedir/${encodeURIComponent(memberId)}`;
