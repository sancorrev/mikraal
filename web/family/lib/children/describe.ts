import type { MessageKey } from "@mikraal/common/i18n";
import type { Right } from "./types";

interface NamedRight {
  right: Right;
  key: MessageKey;
}

/** In the order they are told. */
const RIGHTS: readonly NamedRight[] = [
  { right: "view", key: "rights.view" },
  { right: "documents", key: "rights.documents" },
  { right: "sign", key: "rights.sign" },
  { right: "pay", key: "rights.pay" },
  { right: "notices", key: "rights.notices" },
  { right: "pickup", key: "rights.pickup" },
];

/** What a guardian can and cannot do, to say it with words. `named` are the ones that are told. */
export function splitRights(rights: readonly Right[], named: readonly NamedRight[] = RIGHTS) {
  return {
    can: named.filter((r) => rights.includes(r.right)).map((r) => r.key),
    cannot: named.filter((r) => !rights.includes(r.right)).map((r) => r.key),
  };
}
