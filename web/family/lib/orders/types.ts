import type { PaymentMember } from "../payments/types";

/** As FamilyOrderForm, FamilyOrder and the rest of package 15 in contracts/generated/family.yaml. Amounts in cents of euro. */
export interface OrderItem {
  id: string;
  name: string;
  priceCents: number;
  /** In the order they are chosen from; empty if there is only one. */
  sizes: string[];
}

export interface OrderLine {
  itemId: string;
  name: string;
  size?: string;
  quantity: number;
  /** Of each one when it was ordered. */
  priceCents: number;
}

export interface Order {
  id: string;
  version: number;
  lines: OrderLine[];
  totalCents: number;
  paymentId: string;
  /** Cancelled if the group decided not to ask for it. */
  paymentStatus: "pending" | "in-review" | "paid" | "rejected" | "cancelled";
  /** The form is open and nobody sent a proof. */
  canChange: boolean;
  delivered: boolean;
  placedAt: string;
}

export interface OrderMember {
  member: PaymentMember;
  order?: Order;
}

/** What the group offers to order, and what each one of mine has ordered. */
export interface OrderForm {
  id: string;
  title: string;
  description?: string;
  open: boolean;
  orderBy: string;
  payBy: string;
  items: OrderItem[];
  members: OrderMember[];
}

export interface OrderChoice {
  itemId: string;
  size?: string;
  quantity: number;
}
interface Ordering {
  lines: OrderChoice[];
  /** What the family saw: if it is not so any more, nothing is ordered. */
  totalCents: number;
}
export interface NewOrder extends Ordering {
  /** UUIDv7 made by the app: the same one when trying again. */
  id: string;
  memberId: string;
}
export interface OrderChange extends Ordering {
  version: number;
}

/** Errors are `ApiError`: order-form-changed, order-form-closed, order-exists, order-changed, order-not-editable, group-account-missing and the general ones. */
export interface Orders {
  forms(): Promise<OrderForm[]>;
  form(id: string): Promise<OrderForm>;
  place(formId: string, order: NewOrder): Promise<OrderForm>;
  change(orderId: string, order: OrderChange): Promise<OrderForm>;
  cancel(orderId: string): Promise<OrderForm>;
}
