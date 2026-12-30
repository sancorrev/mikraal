import type { MosaicTile } from "@mikraal/common/mosaic-types";

type Look = Pick<MosaicTile, "fondo" | "forma" | "color" | "giroInicial">;

/** From left to right, with the shapes and colours of the welcome's mosaic. On a narrow screen the first ones are not seen. */
const LOOKS: readonly Look[] = [
  { fondo: "morado", forma: "hoja", color: "blanco", giroInicial: 90 },
  { fondo: "morado-claro", forma: "punto", color: "morado-oscuro" },
  { fondo: "morado-oscuro", forma: "cuarto", color: "lila", giroInicial: 90 },
  { fondo: "lila", forma: "aro", color: "morado", giroInicial: 180 },
  { fondo: "morado", forma: "media", color: "lila", giroInicial: 270 },
  { fondo: "lila", forma: "hoja", color: "morado" },
  { fondo: "morado", forma: "media", color: "blanco" },
  { fondo: "morado-oscuro", forma: "aro", color: "morado-claro" },
  { fondo: "morado-claro", forma: "punto", color: "lila" },
  { fondo: "morado", forma: "cuarto", color: "lila", giroInicial: 180 },
  { fondo: "lila", forma: "media", color: "morado-oscuro", giroInicial: 90 },
  { fondo: "morado", forma: "hoja", color: "morado-claro", giroInicial: 90 },
  { fondo: "morado-oscuro", forma: "punto", color: "morado" },
  { fondo: "morado-claro", forma: "cuarto", color: "blanco" },
  { fondo: "morado", forma: "aro", color: "lila", giroInicial: 90 },
  { fondo: "lila", forma: "cuarto", color: "morado", giroInicial: 270 },
  { fondo: "morado", forma: "media", color: "morado-oscuro", giroInicial: 180 },
  { fondo: "morado-claro", forma: "hoja", color: "morado-oscuro" },
  { fondo: "morado-oscuro", forma: "aro", color: "lila", giroInicial: 270 },
  // Always plain: the button that stops the others is on it.
  { fondo: "morado" },
];

/** In seconds. They come in one after another, and then turn a few at a time, never all together. */
const ENTRANCE_STEP = 0.04;
const FIRST_TURN = 1.6;
const TURNS = 5;

/** The mosaic of the doors: a single row of tiles. */
export const bandTiles: readonly MosaicTile[] = LOOKS.map((look, column) => ({
  ...look,
  columna: column,
  fila: 0,
  entradaRetardo: column * ENTRANCE_STEP,
  bucle: look.forma && (look.forma === "punto" ? "latido" : "giro"),
  bucleRetardo: FIRST_TURN + ((column * 2) % TURNS),
}));
