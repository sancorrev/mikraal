import { mosaicData } from "@mikraal/common/generated/mosaic";
import { cn } from "@/lib/cn";
import { Tile, UNIT } from "./Tile";

/** Tone on tone: it is only noticed when it is looked at. */
const TONES: Readonly<Record<string, string>> = {
  morado: "var(--brand)",
  "morado-oscuro": "var(--brand-strong)",
  "morado-claro": "var(--brand-strong)",
};
const colourOf = (name: string) => TONES[name] ?? "var(--brand-light)";

/** Two rows of the middle, where the staircase still has its gap. What only shows while it moves is not there. */
const [ROW, COLUMNS, ROWS] = [2, mosaicData.columnas, 2];
const TILES = mosaicData.teselas
  .filter(({ fila }) => fila >= ROW && fila < ROW + ROWS)
  .map((tile) => (tile.forma === "mancha" ? { ...tile, forma: undefined } : tile));

/** A few tiles on the purple, still, for the screens where people work. They fill their place from the right. */
export const QuietMosaic = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox={`0 ${ROW * UNIT} ${COLUMNS * UNIT} ${ROWS * UNIT}`}
    preserveAspectRatio="xMaxYMin slice"
    className={cn("pointer-events-none block", className)}
  >
    {TILES.map((tile) => (
      <Tile key={`${tile.columna}-${tile.fila}`} tile={tile} colourOf={colourOf} />
    ))}
  </svg>
);
