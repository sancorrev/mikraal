import { mosaicData } from "@mikraal/common/generated/mosaic";
import type { MosaicTile } from "@mikraal/common/mosaic-types";

export const UNIT = 100;

interface TileProps {
  tile: MosaicTile;
  /** What each colour of the data is painted with. */
  colourOf: (name: string) => string;
  /** Around the shape, for it to move. */
  children?: (shape: React.ReactNode) => React.ReactNode;
}

/** One tile of the mosaic, that clips its shape: docs/diseno/app/animacion. Its background never moves. */
export function Tile({ tile: { columna, fila, fondo, forma, color, giroInicial = 0 }, colourOf, children = (shape) => shape }: TileProps) {
  const shape = forma && mosaicData.formas[forma];
  const background = colourOf(fondo);
  return (
    // A hair wider than its place, so that no seam is seen between two of them.
    <svg x={columna * UNIT} y={fila * UNIT} width={UNIT + 0.6} height={UNIT + 0.6} overflow="hidden" className="group/tile">
      <rect x={-1} y={-1} width={UNIT + 3} height={UNIT + 3} fill={background} shapeRendering="crispEdges" />
      {shape &&
        color &&
        children(
          <g transform={`rotate(${giroInicial} 50 50)`} fill={colourOf(color)}>
            {shape.trazado && <path d={shape.trazado} />}
            {shape.circulo && <circle cx={shape.circulo.centro[0]} cy={shape.circulo.centro[1]} r={shape.circulo.radio} />}
          </g>,
        )}
    </svg>
  );
}
