"use client";

import { mosaicData } from "@mikraal/common/generated/mosaic";
import { tokens, type ColorName } from "@mikraal/common/generated/tokens";
import type { MosaicTile } from "@mikraal/common/mosaic-types";
import { Pause, Play } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Tile, UNIT } from "./Tile";

/** Which part is seen, in tiles: from which column and row, and how many. All of them end in the plain tile of the corner. */
const VIEWS = {
  /** The whole staircase, with its gap at the top left. */
  staircase: { from: [0, 0], size: [4, 5] },
  square: { from: [1, 2], size: [3, 3] },
  strip: { from: [0, 3], size: [4, 2] },
} as const;

interface MosaicProps {
  view: keyof typeof VIEWS;
  className?: string;
}

/**
 * The moving mosaic of the families app's welcome, with its colours and times. Only for the screens where there is
 * nothing to work with. A tile turns under the pointer, and the button in the corner stops them all.
 */
export function Mosaic({ view, className }: MosaicProps) {
  const t = useTexts();
  const [isPaused, setIsPaused] = useState(false);
  const { from, size } = VIEWS[view];
  const Icon = isPaused ? Play : Pause;
  return (
    <div data-slot="mosaic" className={cn("relative", isPaused && "mosaic-paused", className)}>
      <svg
        aria-hidden="true"
        viewBox={[...from, ...size].map((tiles) => tiles * UNIT).join(" ")}
        preserveAspectRatio="xMaxYMax meet"
        className="block size-full"
      >
        {mosaicData.teselas.map((tile) => (
          <Tile key={`${tile.columna}-${tile.fila}`} tile={tile} colourOf={colourOf}>
            {(shape) => <Turning tile={tile}>{shape}</Turning>}
          </Tile>
        ))}
      </svg>
      {/* On the corner tile, which is always plain purple. With reduced motion nothing moves, so there is nothing to stop. */}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t(isPaused ? "mosaic.resume" : "mosaic.pause")}
        onClick={() => setIsPaused(!isPaused)}
        className="absolute right-2 bottom-2 text-on-brand hover:bg-brand-strong focus-visible:-outline-offset-3 focus-visible:outline-on-brand motion-reduce:hidden"
      >
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
      </Button>
    </div>
  );
}

const colourOf = (name: string) => tokens.color[name as ColorName] ?? name;
const seconds = (name: string, value = 0) => ({ [name]: `${value}s` }) as React.CSSProperties;

/** The entrance, the loop and the turn under the pointer add up, each in its own group. */
function Turning({ tile: { bucle, entradaRetardo, bucleRetardo }, children }: { tile: MosaicTile; children: React.ReactNode }) {
  return (
    <g className="mosaic-tile-motion mosaic-entrada" style={seconds("--entrada-retardo", entradaRetardo)}>
      <g className={cn("mosaic-tile-motion", bucle && `mosaic-${bucle}`)} style={seconds("--bucle-retardo", bucleRetardo)}>
        <g className="mosaic-tile-motion transition-[rotate] duration-500 group-hover/tile:rotate-90">{children}</g>
      </g>
    </g>
  );
}
