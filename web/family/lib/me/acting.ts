import type { MessageKey } from "@mikraal/common/i18n";
import type { Right } from "../children/types";

/**
 * What somebody can do on behalf of an adult, in the order it is told: the words of the record and those of each switch.
 * Picking up is left out on purpose (nobody picks up an adult), but the person may still have it: see `rightsToSend`.
 */
export const ACTING: readonly { right: Right; key: MessageKey; title: MessageKey }[] = [
  { right: "view", key: "rights.viewYours", title: "acting.view" },
  { right: "documents", key: "rights.documents", title: "acting.documents" },
  { right: "sign", key: "rights.sign", title: "acting.sign" },
  { right: "pay", key: "rights.pay", title: "acting.pay" },
  { right: "notices", key: "rights.notices", title: "acting.notices" },
];

/** What is chosen on screen, with whatever is not shown there exactly as it was. */
export const rightsToSend = (before: readonly Right[], chosen: readonly Right[]): Right[] => [
  ...ACTING.map((a) => a.right).filter((r) => chosen.includes(r)),
  ...before.filter((r) => !ACTING.some((a) => a.right === r)),
];
