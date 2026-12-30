import { useCallback, useState } from "react";
import { payments } from "@/lib/payments";
import type { Payment, PaymentFilter, PaymentPage } from "@/lib/payments/types";
import type { Resource } from "@/lib/resource";
import { useAction, type Action } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";

interface More {
  /** The first page they go after: when it is loaded again, they are no longer what followed. */
  after: PaymentPage;
  rows: readonly Payment[];
  hasMore: boolean;
}

export interface PaymentsList {
  resource: Resource<PaymentPage>;
  rows: readonly Payment[];
  hasMore: boolean;
  more: Action<[]>;
  reload: () => void;
}

/** The payments that match, a page after another: the server is the one that searches, because it has them all. */
export function usePayments(status: PaymentFilter | undefined, search: string): PaymentsList {
  const text = search.trim() || undefined;
  const [resource, reload] = useResource(useCallback((signal: AbortSignal) => payments.list({ status, search: text }, signal), [status, text]));
  const [next, setNext] = useState<More>();
  const first = resource.status === "ready" ? resource.data : undefined;
  const following = next && next.after === first ? next : undefined;
  const rows = first ? [...first.payments, ...(following?.rows ?? [])] : [];
  const more = useAction(async () => {
    const last = rows.at(-1);
    if (!first || !last) return;
    const page = await payments.list({ status, search: text, before: last.id }, new AbortController().signal);
    setNext({ after: first, rows: [...(following?.rows ?? []), ...page.payments], hasMore: page.hasMore });
  });
  return { resource, rows, hasMore: following?.hasMore ?? first?.hasMore ?? false, more, reload };
}
