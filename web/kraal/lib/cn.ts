import { kraalTextStyles } from "@mikraal/common/generated/kraal-tokens";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our text styles are named `text-body`, like a colour: tailwind-merge has to know they are not one.
const merge = extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: [...kraalTextStyles] }] } } });

/** Joins classes; the last of two that set the same thing wins. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
