import type { Schemas } from "../api/client";

export type OrderForm = Schemas["KraalOrderForm"];
export type OrderFormDetail = Schemas["KraalOrderFormDetail"];
export type OrderItem = Schemas["KraalOrderItem"];
export type OrderedUnits = Schemas["OrderedUnits"];
export type Order = Schemas["KraalOrder"];
export type NewOrderForm = Schemas["NewOrderForm"];
export type OrderFormChange = Schemas["OrderFormChange"];
/** Which orders are cancelled with the form: none, the ones nobody has paid, or every one not handed over. */
export type ClosingCancels = Schemas["OrderFormClosing"]["cancel"];

/** What families can order, only if they want to, and who ordered what. */
export interface OrderDesk {
  list(signal: AbortSignal): Promise<OrderForm[]>;
  one(id: string, signal: AbortSignal): Promise<OrderFormDetail>;
  orders(formId: string, signal: AbortSignal): Promise<Order[]>;
  /** The id is the caller's: sending it again makes no other. */
  create(form: NewOrderForm): Promise<OrderForm>;
  change(id: string, form: OrderFormChange): Promise<OrderForm>;
  close(id: string, cancel: ClosingCancels): Promise<void>;
  /** All of them or none. */
  deliver(formId: string, orderIds: readonly string[], delivered: boolean): Promise<void>;
  cancel(orderId: string): Promise<void>;
}
