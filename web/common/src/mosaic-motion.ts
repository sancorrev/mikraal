import type { MosaicData, MosaicLoop, MosaicTile } from "./mosaic-types";

/** CSS cubic-bezier(x1, y1, x2, y2): eased progress for progress in [0, 1]. */
export function cubicBezier([x1, y1, x2, y2]: number[]): (progress: number) => number {
  const a = x1 ?? 0, b = y1 ?? 0, c = x2 ?? 1, d = y2 ?? 1;
  const sample = (p: number, q: number, t: number) => 3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q + t ** 3;
  const slope = (p: number, q: number, t: number) => 3 * (1 - t) ** 2 * p + 6 * (1 - t) * t * (q - p) + 3 * t * t * (1 - q);
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sample(a, c, t) - x;
      if (Math.abs(err) < 1e-7) return sample(b, d, t);
      const s = slope(a, c, t);
      if (Math.abs(s) < 1e-7) break;
      t -= err / s;
    }
    let lo = 0, hi = 1;
    t = x;
    while (hi - lo > 1e-7) {
      if (sample(a, c, t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sample(b, d, t);
  };
}

/** Rotation in degrees without the tile's giroInicial, and scale around the tile centre. */
export interface TileState {
  rotation: number;
  scale: number;
}

export const RESTING_SECOND = 1.4;

/**
 * The pure motion of the welcome mosaic, only for tests: it is checked against what the browser paints.
 * The entrance (−90° → 0°) and the loop add up. Each loop's curve applies to every segment between keys.
 * [loopSecond] differs from [second] only while the person has paused the loops.
 */
export function tileState(data: MosaicData, tile: MosaicTile, second: number, loopSecond = second): TileState {
  if (!tile.forma) return { rotation: 0, scale: 1 };
  const e = data.entrada;
  const local = Math.min(1, Math.max(0, (second - (tile.entradaRetardo ?? 0)) / e.duracion));
  let rotation = e.desdeGrados + (e.hastaGrados - e.desdeGrados) * cubicBezier(e.curva)(local);
  let scale = 1;
  const loop = tile.bucle ? data.bucles[tile.bucle] : undefined;
  if (loop) {
    const value = loopValue(loop, data.curvaBucles, loopSecond - (tile.bucleRetardo ?? 0));
    if (loop.propiedad === "rotacion") rotation += value;
    else scale = value;
  }
  return { rotation, scale };
}

function loopValue(loop: MosaicLoop, curve: number[], localSecond: number): number {
  if (localSecond < 0) return loop.antesDelRetardo ?? (loop.propiedad === "rotacion" ? 0 : 1);
  const ease = cubicBezier(curve);
  const phase = (localSecond % loop.duracion) / loop.duracion;
  const keys = loop.claves;
  for (let i = 0; i < keys.length - 1; i++) {
    const [p0 = 0, v0 = 0] = keys[i]!;
    const [p1 = 1, v1 = 0] = keys[i + 1]!;
    if (phase <= p1) return v0 + (v1 - v0) * ease(p1 === p0 ? 1 : (phase - p0) / (p1 - p0));
  }
  return keys[keys.length - 1]![1] ?? 0;
}
