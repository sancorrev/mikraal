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
  ...(["canvas", "surface", "muted", "muted-strong", "brand-soft", "attention", "settled"] as const).map((back): [KraalColor, KraalColor] => ["ink", back]),
  ...(["canvas", "surface", "muted", "muted-strong", "brand-soft"] as const).map((back): [KraalColor, KraalColor] => ["ink-soft", back]),
  ["attention-ink", "attention"],
  ["attention-ink", "canvas"],
  ["attention-ink", "surface"],
  ["settled-ink", "settled"],
  ["on-brand", "brand"],
  ["on-brand", "brand-strong"],
];

/** Boxes with nothing inside, marks with a meaning, focus and the logo: 3:1. */
const GRAPHICS: [KraalColor, KraalColor][] = [
  ...(["canvas", "surface", "muted", "brand-soft", "attention"] as const).map((back): [KraalColor, KraalColor] => ["control", back]),
  ...(["canvas", "surface"] as const).map((back): [KraalColor, KraalColor] => ["brand", back]),
  // The current section, the current row and the current tab.
  ...(["canvas", "surface", "brand-soft"] as const).map((back): [KraalColor, KraalColor] => ["brand-ink", back]),
  ["attention-mark", "canvas"],
  ...(["canvas", "surface", "muted", "brand", "brand-soft", "attention", "settled"] as const).map((back): [KraalColor, KraalColor] => ["focus", back]),
];

describe.each<Theme>(["light", "dark"])("contrast of the token pairs, %s", (theme) => {
  it.each(TEXT)("text %s on %s", (a, b) => expect(contrast(a, b, theme)).toBeGreaterThanOrEqual(4.5));
  it.each(GRAPHICS)("mark %s on %s", (a, b) => expect(contrast(a, b, theme)).toBeGreaterThanOrEqual(3));
});
