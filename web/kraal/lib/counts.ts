import type { Translate } from "./i18n";

const counted = (one: "count.families" | "count.people" | "count.members") => (t: Translate, count: number) => t(`${one}.${count === 1 ? "one" : "many"}`, { count });
/** «1 familia», «28 familias». */
export const families = counted("count.families");
export const people = counted("count.people");
export const members = counted("count.members");
