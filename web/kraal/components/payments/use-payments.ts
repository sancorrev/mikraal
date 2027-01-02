import { useCallback } from "react";
import { payments } from "@/lib/payments";
import type { Payment, PaymentFilter, PaymentPage } from "@/lib/payments/types";
import { usePages, type Pages } from "@/lib/use-pages";

export type PaymentsList = Pages<PaymentPage, Payment>;

const rowsOf = (page: PaymentPage) => page.payments;

/** The payments that match, a page after another: the server is the one that searches, because it has them all. */
export function usePayments(status: PaymentFilter | undefined, written: string): PaymentsList {
  const search = written.trim() || undefined;
  return usePages(
    useCallback((before: string | undefined, signal: AbortSignal) => payments.list({ status, search, before }, signal), [status, search]),
    rowsOf,
  );
}
