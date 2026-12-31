import { familyApi } from "../family-api";
import type { OrderForm, Orders } from "./types";

const FORMS = "/v1/family/order-forms";
const form = (id: string) => `${FORMS}/${encodeURIComponent(id)}`;
const order = (id: string) => `/v1/family/orders/${encodeURIComponent(id)}`;

/** listMyOrderForms and what a family does with an order, as in the contract. */
export const ordersApi: Orders = {
  forms: async () => (await familyApi<{ forms: OrderForm[] }>("GET", FORMS)).forms,
  form: (id) => familyApi<OrderForm>("GET", form(id)),
  place: (formId, body) => familyApi<OrderForm>("POST", `${form(formId)}/orders`, body),
  change: (orderId, body) => familyApi<OrderForm>("PUT", order(orderId), body),
  cancel: (orderId) => familyApi<OrderForm>("POST", `${order(orderId)}/cancel`),
};
