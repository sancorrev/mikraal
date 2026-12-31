import type { Order, OrderChoice, OrderItem } from "./types";

/** The limits of the server (S473). */
export const MOST_OF_EACH = 20;
const MOST_CENTS = 1_000_000;

/** So many of one item and size. The size is missing until it is chosen. */
export interface DraftLine {
  itemId: string;
  size?: string;
  quantity: number;
}
export type OrderDraft = readonly DraftLine[];

/** What can be chosen: what is offered now and, in an order that is changed, what it already had, with the price it had. */
export function choosable(items: readonly OrderItem[], order?: Order): OrderItem[] {
  const had = order?.lines ?? [];
  const sizesHad = (id: string) => had.filter((l) => l.itemId === id && l.size).map((l) => l.size!);
  const offered = items.map((i) => ({
    ...i,
    priceCents: had.find((l) => l.itemId === i.id)?.priceCents ?? i.priceCents,
    sizes: [...i.sizes, ...sizesHad(i.id).filter((s) => !i.sizes.includes(s))],
  }));
  const gone = had.filter((l, n) => !items.some((i) => i.id === l.itemId) && had.findIndex((x) => x.itemId === l.itemId) === n);
  return [...offered, ...gone.map(({ itemId, name, priceCents }) => ({ id: itemId, name, priceCents, sizes: sizesHad(itemId) }))];
}

export const draftOf = (order?: Order): OrderDraft => order?.lines.map(({ itemId, size, quantity }) => ({ itemId, quantity, ...(size ? { size } : {}) })) ?? [];

/** Its lines with their place in the draft. */
export const linesOfItem = (draft: OrderDraft, itemId: string) => draft.map((line, at) => ({ ...line, at })).filter((l) => l.itemId === itemId);
/** The ones that no other line of the same item has. */
export const sizesLeft = (draft: OrderDraft, { id, sizes }: OrderItem, at?: number) => sizes.filter((s) => !draft.some((l, n) => n !== at && l.itemId === id && l.size === s));

export const totalOf = (draft: OrderDraft, items: readonly OrderItem[]) => draft.reduce((sum, l) => sum + l.quantity * (items.find((i) => i.id === l.itemId)?.priceCents ?? 0), 0);
export const canAdd = (draft: OrderDraft, items: readonly OrderItem[], item: OrderItem, quantity: number) => quantity < MOST_OF_EACH && totalOf(draft, items) + item.priceCents <= MOST_CENTS;

/** One more or one less. At zero, the line is not there. */
export const counted = (draft: OrderDraft, at: number, quantity: number): OrderDraft => (quantity === 0 ? draft.filter((_, n) => n !== at) : draft.map((l, n) => (n === at ? { ...l, quantity } : l)));
export const sized = (draft: OrderDraft, at: number, size: string): OrderDraft => draft.map((l, n) => (n === at ? { ...l, size } : l));
export const added = (draft: OrderDraft, itemId: string): OrderDraft => [...draft, { itemId, quantity: 1 }];

/** The first one that needs a size and has none. */
export const withoutSize = (draft: OrderDraft, items: readonly OrderItem[]) => draft.find((l) => !l.size && items.some((i) => i.id === l.itemId && i.sizes.length > 0));

/** What stays of what was chosen when the group changes what it offers: a size that is gone is asked again. */
export const stillOffered = (draft: OrderDraft, items: readonly OrderItem[]): OrderDraft =>
  draft.flatMap(({ size, ...line }) => {
    const item = items.find((i) => i.id === line.itemId);
    return item ? [{ ...line, ...(size && item.sizes.includes(size) ? { size } : {}) }] : [];
  });

export const choicesOf = (draft: OrderDraft): OrderChoice[] => draft.map(({ itemId, size, quantity }) => ({ itemId, quantity, ...(size ? { size } : {}) }));
