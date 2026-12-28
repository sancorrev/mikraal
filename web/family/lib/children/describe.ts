import type { MessageKey } from "@mikraal/common/i18n";
import type { Right } from "./types";

/** In the order they are told. */
const RIGHTS: readonly { right: Right; key: MessageKey }[] = [
  { right: "view", key: "rights.view" },
  { right: "documents", key: "rights.documents" },
  { right: "sign", key: "rights.sign" },
  { right: "pay", key: "rights.pay" },
  { right: "notices", key: "rights.notices" },
  { right: "pickup", key: "rights.pickup" },
];

/** What a guardian can and cannot do, to say it with words. */
export function splitRights(rights: readonly Right[]) {
  return {
    can: RIGHTS.filter((r) => rights.includes(r.right)).map((r) => r.key),
    cannot: RIGHTS.filter((r) => !rights.includes(r.right)).map((r) => r.key),
  };
}
