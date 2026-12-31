import { PAYMENTS } from "../payments/routes";

export const ORDERS = `${PAYMENTS}/pedidos` as const;
export const NEW_ORDER_FORM = `${ORDERS}/nuevo` as const;
export const orderFormHref = (id: string) => `${ORDERS}/${id}`;
export const editOrderFormHref = (id: string) => `${orderFormHref(id)}/editar`;
