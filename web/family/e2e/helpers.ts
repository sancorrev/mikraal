import type { Page } from "@playwright/test";

/** Freezes every animation of the page at [second], as bienvenida.html's fotograma(s) does. */
export async function freezeAt(page: Page, second: number) {
  await page.evaluate((s) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = s * 1000;
    }
  }, second);
}

export interface PaintedTile {
  tile: string;
  rotation: number;
  scale: number;
}

/** Reads, for each tile with a shape, the rotation and scale the browser is painting. */
export async function paintedTiles(page: Page): Promise<PaintedTile[]> {
  return page.evaluate(() => {
    const decompose = (el: Element) => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform);
      return { rotation: (Math.atan2(m.b, m.a) * 180) / Math.PI, scale: Math.hypot(m.a, m.b) };
    };
    return [...document.querySelectorAll("[data-tile]")].flatMap((tile) => {
      const entrance = tile.querySelector('[data-motion="entrada"]');
      const loop = tile.querySelector('[data-motion="bucle"]');
      if (!entrance || !loop) return [];
      const e = decompose(entrance), l = decompose(loop);
      return [{ tile: tile.getAttribute("data-tile")!, rotation: e.rotation + l.rotation, scale: l.scale }];
    });
  });
}

export const sameAngle = (a: number, b: number) => {
  const d = (((a - b) % 360) + 540) % 360 - 180;
  return Math.abs(d);
};
