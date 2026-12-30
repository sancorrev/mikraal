import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const read = (path: string) => readFileSync(join(__dirname, "../../..", path), "utf8");
const paths = (text: string) => text.match(/M[\d.]+ [\d.]+[AC][^"]+Z/g);

test.each([
  ["the logo", "docs/diseno/logos/mikraal-simbolo-morado.svg", "web/family/components/ui.tsx", 3],
  ["the leaves", "docs/diseno/app/hojas.svg", "web/family/components/LeafCorner.tsx", 6],
])("%s of the screens is the one of the design", (_, design, component, count) => {
  expect(paths(read(design))).toHaveLength(count);
  expect(paths(read(component))).toEqual(paths(read(design)));
});
