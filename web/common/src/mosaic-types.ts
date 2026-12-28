/** The shape of docs/diseno/app/animacion/teselas.json. Keys keep the file's names. */
export interface MosaicShape {
  trazado?: string;
  circulo?: { centro: number[]; radio: number };
  ranura?: { desde: number[]; hasta: number[]; grosor: number; color: string };
}

export interface MosaicLoop {
  duracion: number;
  propiedad: "rotacion" | "escala";
  claves: number[][];
  antesDelRetardo?: number;
}

export interface MosaicTile {
  columna: number;
  fila: number;
  fondo: string;
  forma?: string;
  color?: string;
  giroInicial?: number;
  entradaRetardo?: number;
  bucle?: string;
  bucleRetardo?: number;
}

export interface MosaicData {
  nota?: string;
  columnas: number;
  filas: number;
  formas: Record<string, MosaicShape>;
  entrada: { desdeGrados: number; hastaGrados: number; duracion: number; curva: number[] };
  curvaBucles: number[];
  bucles: Record<string, MosaicLoop>;
  teselas: MosaicTile[];
}
