import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kraalColors } from "../src/generated/kraal-tokens";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const app: { color: Record<string, string> } = JSON.parse(read("../../../docs/diseno/app/tokens-app.json"));
const kraal: {
  propio: Record<string, { valor: string }>;
  color: Record<string, { claro: string; oscuro: string }>;
  alto: Record<"button" | "control" | "control-sm" | "main" | "row", { tactil: number; escritorio: number }>;
} = JSON.parse(read("../../../docs/diseno/tokens-kraal.json"));
const theme = read("../src/generated/kraal-theme.css");
const css = read("../src/generated/kraal-tokens.css");

describe("tokens of the kraal web", () => {
  it("take the purple of the families app", () => {
    expect(kraalColors.brand.light).toBe(app.color.morado!.toLowerCase());
  });
  it("name the colours of the brand, and add only the green of what is settled", () => {
    expect(Object.keys(kraal.propio)).toEqual(["verde"]);
    expect(JSON.stringify(kraal.color)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
  it("have the same roles in dark, by the system and by attribute", () => {
    expect(css.match(/color-scheme: dark;/g)).toHaveLength(2);
    expect(css.match(new RegExp(`--surface: ${kraalColors.surface.dark};`, "g"))).toHaveLength(2);
  });
  it("are compact only with room and a mouse, and as tall as a finger needs otherwise", () => {
    expect(theme).toContain("@custom-variant compact (@media (min-width: 768px) and (pointer: fine));");
    for (const name of ["control", "control-sm", "main", "row"] as const) {
      expect(kraal.alto[name].tactil, name).toBeGreaterThanOrEqual(48);
      expect(kraal.alto[name].escritorio, name).toBeGreaterThanOrEqual(24);
    }
  });
  it("draw a button smaller than what a finger presses, by what its area adds: 4 px on each side", () => {
    expect(kraal.alto.button.tactil + 2 * 4).toBeGreaterThanOrEqual(48);
    expect(kraal.alto.button.escritorio).toBeGreaterThanOrEqual(24);
  });
  it("round every corner of a control alike", () => expect(theme).not.toContain("@utility corner"));
  it("leave Tailwind's own palette out of reach", () => expect(theme).toContain("--*: initial;"));
});
