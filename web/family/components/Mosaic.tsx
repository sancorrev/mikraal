import { mosaicData } from "@mikraal/common/generated/mosaic";
import { tokens, type ColorName } from "@mikraal/common/generated/tokens";
import type { MosaicTile } from "@mikraal/common/mosaic-types";

const UNIT = 100;
const color = (name: string) => tokens.color[name as ColorName] ?? name;
const kebab = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * The welcome mosaic, generated from teselas.json with the markup of bienvenida.html. It is plain SVG
 * animated by CSS (mosaic.css, also generated): React paints it once, on the server, at second 0.
 *
 * Each tile is a 100 × 100 viewport that clips its shape. Inside, two nested groups add the entrance turn
 * and the loop; the innermost group holds the shape with its giroInicial.
 */
export function Mosaic({ tiles = mosaicData.teselas }: { tiles?: MosaicTile[] }) {
  const { columnas, filas } = mosaicData;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${columnas * UNIT} ${filas * UNIT}`}
      preserveAspectRatio="xMidYMin meet"
      data-mosaic=""
      style={{ display: "block", width: "100%", height: "auto" }}
    >
      {tiles.map((t) => <Tile key={`${t.columna}-${t.fila}`} tile={t} />)}
    </svg>
  );
}

function Tile({ tile }: { tile: MosaicTile }) {
  const shape = tile.forma ? mosaicData.formas[tile.forma] : undefined;
  const background = color(tile.fondo);
  const fill = tile.color ? color(tile.color) : undefined;
  return (
    // 100.6 wide so neighbouring tiles overlap by a hair: no seams.
    <svg
      x={tile.columna * UNIT}
      y={tile.fila * UNIT}
      width={UNIT + 0.6}
      height={UNIT + 0.6}
      overflow="hidden"
      data-tile={`${tile.columna},${tile.fila}`}
    >
      {/* The background does not turn. */}
      <rect x={-1} y={-1} width={UNIT + 3} height={UNIT + 3} fill={background} shapeRendering="crispEdges" />
      {shape && fill && (
        <g
          className="mosaic-tile-motion mosaic-entrada"
          data-motion="entrada"
          style={{ "--entrada-retardo": `${tile.entradaRetardo ?? 0}s` } as React.CSSProperties}
        >
          <g
            className={`mosaic-tile-motion${tile.bucle ? ` mosaic-${kebab(tile.bucle)}` : ""}`}
            data-motion="bucle"
            style={{ "--bucle-retardo": `${tile.bucleRetardo ?? 0}s` } as React.CSSProperties}
          >
            <g transform={`rotate(${tile.giroInicial ?? 0} 50 50)`}>
              {shape.trazado && <path d={shape.trazado} fill={fill} />}
              {shape.circulo && (
                <circle cx={shape.circulo.centro[0]} cy={shape.circulo.centro[1]} r={shape.circulo.radio} fill={fill} />
              )}
              {shape.ranura && (
                // "el del fondo": the slot is painted in the tile's background colour.
                <path
                  d={`M${shape.ranura.desde.join(" ")}L${shape.ranura.hasta.join(" ")}`}
                  stroke={background}
                  strokeWidth={shape.ranura.grosor}
                />
              )}
            </g>
          </g>
        </g>
      )}
    </svg>
  );
}
