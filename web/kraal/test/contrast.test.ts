import { kraalColors, type KraalColor } from "@mikraal/common/generated/kraal-tokens";
import { describe, expect, it } from "vitest";

type Theme = "light" | "dark";

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = Number.parseInt(color.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: KraalColor, b: KraalColor, theme: Theme): number {
  const [light, dark] = [luminance(kraalColors[a][theme]), luminance(kraalColors[b][theme])].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** Every pair the components use. WCAG 2.2 AA: text 4.5:1. */
const TEXT: [KraalColor, KraalColor][] = [
  ["ink", "surface"],
  ["ink", "muted"],
  ["ink", "muted-strong"],
  // `ink-soft` does not reach it on `brand-soft`: there, all the text is `ink`.
  ["ink", "brand-soft"],
  ["ink-soft", "surface"],
  ["ink-soft", "muted"],
  ["ink-soft", "muted-strong"],
  ["on-brand", "brand"],
];

/** Boxes with nothing inside, marks with a meaning, focus and the logo: 3:1. */
const GRAPHICS: [KraalColor, KraalColor][] = [
  ["control", "surface"],
  ["control", "muted"],
  ["brand", "surface"],
  ["brand", "muted"],
  ["focus", "surface"],
  ["focus", "muted"],
  ["focus", "brand"],
  ["focus", "brand-soft"],
];

describe.each<Theme>(["light", "dark"])("contrast of the token pairs, %s", (theme) => {
  it.each(TEXT)("text %s on %s", (a, b) => expect(contrast(a, b, theme)).toBeGreaterThanOrEqual(4.5));
  it.each(GRAPHICS)("mark %s on %s", (a, b) => expect(contrast(a, b, theme)).toBeGreaterThanOrEqual(3));
});
