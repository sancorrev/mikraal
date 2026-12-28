import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kraalColors } from "../src/generated/kraal-tokens";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const app: { color: Record<string, string>; radio: Record<string, number> } = JSON.parse(
  read("../../../docs/diseno/app/tokens-app.json"),
);
const theme = read("../src/generated/kraal-theme.css");
const css = read("../src/generated/kraal-tokens.css");

describe("tokens of the kraal web", () => {
  it("are the colours of the families app, in light", () => {
    const palette = Object.values(app.color).map((color) => color.toLowerCase());
    for (const [role, { light }] of Object.entries(kraalColors)) {
      expect(palette, role).toContain(light.slice(0, 7));
    }
    expect(kraalColors.brand.light).toBe(app.color.morado!.toLowerCase());
  });
  it("say in the design which colour of the app each one is, with none of their own", () => {
    expect(read("../../../docs/diseno/tokens-kraal.json")).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
  it("have the same roles in dark, by the system and by attribute", () => {
    expect(css.match(/color-scheme: dark;/g)).toHaveLength(2);
    expect(css.match(new RegExp(`--surface: ${kraalColors.surface.dark};`, "g"))).toHaveLength(2);
  });
  it("keep the square corner of the app", () => {
    expect(css).toContain(`--radius-control: ${app.radio.control}px;`);
    expect(theme).toContain("border-radius: var(--radius-control) var(--radius-control) 0 var(--radius-control);");
  });
  it("leave Tailwind's own palette out of reach", () => expect(theme).toContain("--*: initial;"));
});
