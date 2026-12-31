import type { MessageKey } from "@/lib/i18n";
import type { DateGap } from "@/lib/payments/ledger-draft";

export const DATE_GAPS: Readonly<Record<DateGap, MessageKey>> = {
  "no-date": "payments.missing.date",
  future: "control.missing.future",
  old: "control.missing.old",
};
