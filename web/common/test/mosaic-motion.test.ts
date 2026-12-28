import { describe, expect, it } from "vitest";
import { mosaicData as data } from "../src/generated/mosaic";
import { tileState, cubicBezier } from "../src/mosaic-motion";

// The "Comprobación" table of docs/diseno/app/animacion/animacion-bienvenida.md.
const shaped = data.teselas.filter((t) => t.forma);
const turning = shaped.filter((t) => t.bucle !== "mancha");
const spinners = shaped.filter((t) => t.bucle === "giro");
const tile = (c: number, r: number) => data.teselas.find((t) => t.columna === c && t.fila === r)!;
const at = (c: number, r: number, s: number) => tileState(data, tile(c, r), s);

describe("welcome mosaic motion", () => {
  it("reads the 14 tiles of teselas.json", () => {
    expect(data.columnas).toBe(4);
    expect(data.filas).toBe(5);
    expect(data.teselas).toHaveLength(14);
  });

  it("second 0: every turning shape waits at −90°, scale 1", () => {
    for (const t of turning) expect(tileState(data, t, 0)).toEqual({ rotation: -90, scale: 1 });
  });

  it("before its turn a shape is still at −90°, never hidden", () => {
    const last = tile(0, 4);
    expect(tileState(data, last, (last.entradaRetardo ?? 0) - 0.01).rotation).toBeCloseTo(-90, 6);
  });

  it("second 1.4: every turning shape at 0°, scale 1", () => {
    for (const t of turning) {
      const s = tileState(data, t, 1.4);
      expect(s.rotation).toBeCloseTo(0, 6);
      expect(s.scale).toBe(1);
    }
  });

  it("second 1.4: both blots at scale 0", () => {
    const blots = shaped.filter((t) => t.forma === "mancha");
    expect(blots).toHaveLength(2);
    for (const t of blots) expect(tileState(data, t, 1.4).scale).toBe(0);
  });

  it("second 7: the split leaf at (3, 2) has turned 90°", () => {
    expect(tile(3, 2).forma).toBe("hoja-partida");
    expect(at(3, 2, 7).rotation).toBeCloseTo(90, 6);
  });

  it("second 12.2: the dot at (2, 2) is at 1.55", () => {
    expect(tile(2, 2).forma).toBe("punto");
    expect(at(2, 2, 12.2).scale).toBeCloseTo(1.55, 6);
  });

  it("second 15: blots at (3, 1) and (1, 3) cover their tiles", () => {
    expect(at(3, 1, 15).scale).toBeCloseTo(1, 6);
    expect(at(1, 3, 15).scale).toBeCloseTo(1, 6);
  });

  it("24 s plus its delay: every spinner back to a full turn, as when it started", () => {
    for (const t of spinners) {
      const s = tileState(data, t, 24 + (t.bucleRetardo ?? 0));
      // 360° is the same pose as 0°: at the cycle boundary CSS (and this function) shows the 0 % key.
      expect(((s.rotation % 360) + 360) % 360).toBeCloseTo(0, 6);
      expect(tileState(data, t, 24 + (t.bucleRetardo ?? 0) - 1e-6).rotation).toBeCloseTo(360, 3);
      expect(s.scale).toBe(1);
    }
  });

  it("each quarter turn takes 0.96 s, then rests", () => {
    const t = tile(3, 0), d = t.bucleRetardo ?? 0;
    expect(tileState(data, t, d + 0.96).rotation).toBeCloseTo(90, 6);
    expect(tileState(data, t, d + 5).rotation).toBeCloseTo(90, 6);
    const mid = tileState(data, t, d + 0.48).rotation;
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(89);
  });

  it("loops start staggered, never together", () => {
    const starts = shaped.map((t) => t.bucleRetardo ?? 0).sort((a, b) => a - b);
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(0.5 - 1e-9);
  });

  it("mostly one or two pieces move, never all at once", () => {
    // Over a full 24 s cycle. The data itself lets up to five overlap around second 11, as in the 10.4 s frame.
    const counts: number[] = [];
    for (let s = 10; s < 34; s += 0.02) {
      counts.push(
        shaped.filter((t) => {
          const a = tileState(data, t, s), b = tileState(data, t, s + 0.02);
          return Math.abs(a.rotation - b.rotation) > 1e-3 || Math.abs(a.scale - b.scale) > 1e-4;
        }).length,
      );
    }
    expect(Math.max(...counts)).toBeLessThanOrEqual(shaped.length / 2);
    expect(counts.filter((c) => c <= 2).length / counts.length).toBeGreaterThanOrEqual(0.7);
  });

  it("pausing the loops freezes them but not the entrance", () => {
    expect(tileState(data, tile(2, 2), 20, 12.2)).toEqual({ rotation: 0, scale: expect.closeTo(1.55, 6) });
  });

  it("cubic-bezier matches CSS endpoints and is monotonic", () => {
    const ease = cubicBezier([0.6, 0, 0.2, 1]);
    let prev = 0;
    for (let i = 0; i <= 100; i++) {
      const v = ease(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
    expect(ease(1)).toBe(1);
  });
});
