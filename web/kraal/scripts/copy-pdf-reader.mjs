// Copies to public/pdf what the PDF reader asks for while it works: its worker, the fonts every PDF can name without
// carrying them and the decoders of some pictures. Git-ignored: it always comes from the version in package.json.
import { cpSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const reader = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
const out = join(dirname(fileURLToPath(import.meta.url)), "../public/pdf");

// Copied over, without emptying it first: two builds can be doing it at once.
mkdirSync(out, { recursive: true });
cpSync(join(reader, "build/pdf.worker.min.mjs"), join(out, "pdf.worker.min.mjs"));
cpSync(join(reader, "standard_fonts"), join(out, "standard_fonts"), { recursive: true });
// Not the interpreter that comes with them, which is what would run a PDF's scripts.
cpSync(join(reader, "wasm"), join(out, "wasm"), { recursive: true, filter: (file) => !/quickjs/i.test(file) });
