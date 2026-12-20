import { expect, test } from "@playwright/test";
import { mosaicData as data } from "@mikraal/common/generated/mosaic";
import { tileState } from "@mikraal/common/mosaic-motion";
import { freezeAt, paintedTiles, sameAngle } from "./helpers";

const tileAt = (key: string) => {
  const [c, r] = key.split(",").map(Number);
  return data.teselas.find((t) => t.columna === c && t.fila === r)!;
};

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
});

test.describe("what the browser paints matches teselas.json", () => {
  // The "Comprobación" table, then a dense sweep over the first 30 s.
  const table = [0, 1.4, 7, 12.2, 15, 24 + 1.6, 24 + 6.1];
  const sweep = Array.from({ length: 80 }, (_, i) => +(i * 0.377).toFixed(3));

  for (const second of [...new Set([...table, ...sweep])]) {
    test(`at ${second} s`, async ({ page }) => {
      await freezeAt(page, second);
      const painted = await paintedTiles(page);
      expect(painted).toHaveLength(data.teselas.filter((t) => t.forma).length);
      for (const p of painted) {
        const expected = tileState(data, tileAt(p.tile), second);
        expect(sameAngle(p.rotation, expected.rotation), `rotation of ${p.tile}`).toBeLessThan(0.6);
        expect(Math.abs(p.scale - expected.scale), `scale of ${p.tile}`).toBeLessThan(0.006);
      }
    });
  }
});

test("Comprobación: second 0, every turning shape at −90°; 1.4, all at 0° and both blots at 0", async ({ page }) => {
  await freezeAt(page, 0);
  for (const p of await paintedTiles(page)) {
    if (tileAt(p.tile).bucle !== "mancha") expect(sameAngle(p.rotation, -90)).toBeLessThan(0.01);
  }
  await freezeAt(page, 1.4);
  for (const p of await paintedTiles(page)) {
    const t = tileAt(p.tile);
    if (t.bucle === "mancha") expect(p.scale).toBe(0);
    else {
      expect(sameAngle(p.rotation, 0)).toBeLessThan(0.01);
      expect(p.scale).toBeCloseTo(1, 4);
    }
  }
});

test("Comprobación: 7 s split leaf (3,2) at 90°; 12.2 s dot (2,2) at 1.55; 15 s both blots at 1", async ({ page }) => {
  await freezeAt(page, 7);
  expect(sameAngle((await paintedTiles(page)).find((p) => p.tile === "3,2")!.rotation, 90)).toBeLessThan(0.01);
  await freezeAt(page, 12.2);
  expect((await paintedTiles(page)).find((p) => p.tile === "2,2")!.scale).toBeCloseTo(1.55, 3);
  await freezeAt(page, 15);
  const tiles = await paintedTiles(page);
  for (const key of ["3,1", "1,3"]) expect(tiles.find((p) => p.tile === key)!.scale).toBeCloseTo(1, 3);
});

test("shapes turn around the tile centre (50, 50), also in WebKit", async ({ page }) => {
  await freezeAt(page, 0);
  const box = await page.evaluate(() => {
    const tile = document.querySelector('[data-tile="3,3"]')!; // the half disc, at −90° on arrival
    const shape = tile.querySelector("path")!.getBoundingClientRect();
    const frame = tile.querySelector("rect")!.getBoundingClientRect();
    return { shape: [shape.left, shape.top, shape.width, shape.height], frame: [frame.left, frame.top, frame.width] };
  });
  // Turned −90° around the centre, the top half disc becomes the left half: same box as the tile's left half.
  const unit = (box.frame[2]! - 0) / 103;
  expect(Math.abs(box.shape[0]! - (box.frame[0]! + unit))).toBeLessThan(1.5);
  expect(Math.abs(box.shape[2]! - 50 * unit)).toBeLessThan(1.5);
  expect(Math.abs(box.shape[3]! - 100 * unit)).toBeLessThan(1.5);
});
