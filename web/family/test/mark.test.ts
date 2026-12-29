import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const paths = (text: string) => text.match(/M[\d.]+ [\d.]+C[^"]+Z/g);

test("the mark drawn on the screens is the one of the logo", () => {
  const logo = readFileSync(join(__dirname, "../../../docs/diseno/logos/mikraal-simbolo-morado.svg"), "utf8");
  const drawn = readFileSync(join(__dirname, "../components/ui.tsx"), "utf8");
  expect(paths(logo)).toHaveLength(3);
  expect(paths(drawn)).toEqual(paths(logo));
});
