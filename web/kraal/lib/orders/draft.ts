import { centsOf, writtenAmount } from "../money";
import { sameSections } from "../sections";
import { uuidv7 } from "../uuid";
import type { NewOrderForm, OrderForm, OrderFormChange, OrderItem } from "./types";

/** Limits of the contract. */
export const LENGTHS = { title: 100, description: 1000, item: 80, size: 20 } as const;
export const MOST_ITEMS = 30;
const MOST_SIZES = 20;

export interface ItemDraft {
  id: string;
  name: string;
  price: string;
  /** With commas between them; empty if there is only one. */
  sizes: string;
}

/** What is being written, as it is in the fields. */
export interface OrderFormDraft {
  title: string;
  description: string;
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
  orderBy: string;
  payBy: string;
  items: readonly ItemDraft[];
}

export const emptyItem = (): ItemDraft => ({ id: uuidv7(), name: "", price: "", sizes: "" });
export const emptyDraft = (): OrderFormDraft => ({ title: "", description: "", isForAll: true, sectionIds: new Set(), orderBy: "", payBy: "", items: [emptyItem()] });

export const draftOf = ({ title, description, allSections, sections, orderBy, payBy, items }: OrderForm): OrderFormDraft => ({
  title,
  description: description ?? "",
  isForAll: allSections,
  sectionIds: new Set(sections.map(({ id }) => id)),
  orderBy,
  payBy,
  items: items.map(({ id, name, priceCents, sizes }) => ({ id, name, price: writtenAmount(priceCents), sizes: sizes.join(", ") })),
});

/** «S, M, L»: without what is empty or is there twice. */
export const sizesOf = (written: string) => [...new Set(written.split(",").map((size) => size.trim()).filter(Boolean))];

export type OrderFormGap =
  | "no-title" | "no-order-by" | "past-order-by" | "no-pay-by" | "past-pay-by" | "pay-before-order" | "no-sections"
  | "no-item" | "same-item" | "no-price" | "long-size" | "many-sizes";
export interface MissingInOrderForm {
  gap: OrderFormGap;
  /** `title`, `orderBy`, `sections` or `price-0`: which field to go to. */
  field: string;
}

function itemGap({ name, price, sizes }: ItemDraft, at: number, items: readonly ItemDraft[]): MissingInOrderForm | undefined {
  const called = (one: ItemDraft) => one.name.trim().toLowerCase();
  if (!name.trim()) return { gap: "no-item", field: `name-${at}` };
  if (items.slice(0, at).some((one) => called(one) === name.trim().toLowerCase())) return { gap: "same-item", field: `name-${at}` };
  if (!centsOf(price)) return { gap: "no-price", field: `price-${at}` };
  const all = sizesOf(sizes);
  if (all.some(({ length }) => length > LENGTHS.size)) return { gap: "long-size", field: `sizes-${at}` };
  return all.length > MOST_SIZES ? { gap: "many-sizes", field: `sizes-${at}` } : undefined;
}

/** The first thing that is missing, in the order of the form. A day that went by can stay if it is the one it had (`before`). */
export function orderFormGap(draft: OrderFormDraft, today: string, before?: OrderFormDraft): MissingInOrderForm | undefined {
  const { title, orderBy, payBy, isForAll, sectionIds, items } = draft;
  if (!title.trim()) return { gap: "no-title", field: "title" };
  if (!orderBy) return { gap: "no-order-by", field: "orderBy" };
  if (orderBy < today && orderBy !== before?.orderBy) return { gap: "past-order-by", field: "orderBy" };
  if (!payBy) return { gap: "no-pay-by", field: "payBy" };
  if (payBy < orderBy) return { gap: "pay-before-order", field: "payBy" };
  if (payBy < today && payBy !== before?.payBy) return { gap: "past-pay-by", field: "payBy" };
  if (!isForAll && sectionIds.size === 0) return { gap: "no-sections", field: "sections" };
  for (const [at, item] of items.entries()) {
    const gap = itemGap(item, at, items);
    if (gap) return gap;
  }
  return undefined;
}

const itemOf = ({ id, name, price, sizes }: ItemDraft): OrderItem => ({ id, name: name.trim(), priceCents: centsOf(price)!, sizes: sizesOf(sizes) });

const contentOf = ({ title, description, isForAll, sectionIds, orderBy, payBy, items }: OrderFormDraft) => ({
  title: title.trim(),
  ...(description.trim() ? { description: description.trim() } : {}),
  allSections: isForAll,
  sectionIds: isForAll ? [] : [...sectionIds],
  orderBy,
  payBy,
  items: items.map(itemOf),
});

export const newOrderFormOf = (id: string, draft: OrderFormDraft): NewOrderForm => ({ id, ...contentOf(draft) });
export const changeOf = (version: number, draft: OrderFormDraft): OrderFormChange => ({ version, ...contentOf(draft) });

const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/** Somebody else has saved meanwhile: what was written here stays, and the rest is as they have left it. */
export function rebased(draft: OrderFormDraft, before: OrderFormDraft, now: OrderFormDraft): OrderFormDraft {
  const own = (["title", "description", "orderBy", "payBy", "items"] as const).filter((key) => !isSame(draft[key], before[key]));
  const { isForAll, sectionIds } = sameSections(draft, before) ? now : draft;
  return { ...now, ...Object.fromEntries(own.map((key) => [key, draft[key]])), isForAll, sectionIds };
}
