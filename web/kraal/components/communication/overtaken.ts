import type { Translate } from "@/lib/i18n";
import { decide } from "@/lib/requests/overtaken";

const CHANGED: ReadonlySet<string> = new Set(["announcement-changed", "announcement-withdrawn", "announcement-field-fixed"]);

/** Does something with an announcement. If a colleague has changed it meanwhile, that is said. */
export const unlessChanged = (t: Translate, act: () => Promise<unknown>) => decide(act, async () => t("board.overtaken"), CHANGED);
