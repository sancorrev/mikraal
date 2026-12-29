import qrcode from "qrcode-generator";

/** The margin that a reader needs around, in modules. */
const QUIET = 4;
/** Black on white in both themes, on paper too: a QR in other colours, or inverted, is not read by every phone. */
const INK = "#000000";
const PAPER = "#ffffff";

/** The squares of a QR, made here: the link of the group is not sent to anybody to draw it. */
export function qrModules(text: string): boolean[][] {
  // «M» puts up with a poster that is a bit creased.
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => code.isDark(row, column)));
}

/** Draws it with whole pixels, at least as big as `least`: blurred edges are not read. */
export function drawQr(canvas: HTMLCanvasElement, text: string, least: number): void {
  const modules = qrModules(text);
  const side = modules.length + QUIET * 2;
  const scale = Math.ceil(least / side);
  canvas.width = canvas.height = side * scale;
  const pen = canvas.getContext("2d");
  if (!pen) return;
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = INK;
  modules.forEach((row, y) => row.forEach((isDark, x) => isDark && pen.fillRect((x + QUIET) * scale, (y + QUIET) * scale, scale, scale)));
}

/** For a poster: big enough for an A4. */
const PRINTED = 1600;

export function qrImage(text: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  drawQr(canvas, text, PRINTED);
  return new Promise((resolve, reject) => canvas.toBlob((image) => (image ? resolve(image) : reject(new Error("The QR could not be drawn"))), "image/png"));
}
