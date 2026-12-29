import { kraalMeasures, kraalTextStyles } from "@mikraal/common/generated/kraal-tokens";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our text styles are named `text-body`, like a colour, and our measures `h-row`: tailwind-merge has to know what they are.
const merge = extendTailwindMerge({
  extend: { theme: { spacing: [...kraalMeasures] }, classGroups: { "font-size": [{ text: [...kraalTextStyles] }] } },
});

/** Joins classes; the last of two that set the same thing wins. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
