// Generates what the apps take from docs/diseno, so nothing is copied by hand:
//  - tokens.css / tokens.ts from docs/diseno/app/tokens-app.json
//  - mosaic.ts and mosaic.css (keyframes, curves, delays) from docs/diseno/app/animacion/teselas.json
//  - brand files and PWA icons, copied untouched into family/public
// Run with `pnpm generate`. The outputs are git-ignored: change the JSON or SVG and regenerate.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const docs = join(repo, "docs/diseno");
const out = join(here, "../src/generated");
const publicDir = join(repo, "web/family/public");
mkdirSync(out, { recursive: true });

const header = (src) => `/* Generated from ${src} by web/common/scripts/generate.mjs. Do not edit. */\n`;
const kebab = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const camel = (s) => kebab(s).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const rem = (px) => `${+(px / 16).toFixed(4)}rem`;

// ---- Tokens ----
const tokens = JSON.parse(readFileSync(join(docs, "app/tokens-app.json"), "utf8"));
const css = [":root {"];
for (const [k, v] of Object.entries(tokens.color)) css.push(`  --color-${kebab(k)}: ${v};`);
for (const group of ["radio", "espacio", "alto"]) {
  for (const [k, v] of Object.entries(tokens[group])) css.push(`  --${group}-${kebab(k)}: ${v}px;`);
}
const families = { "Bricolage Grotesque": "var(--font-bricolage)", Inter: "var(--font-inter)" };
for (const [k, t] of Object.entries(tokens.texto)) {
  const n = kebab(k);
  css.push(`  --texto-${n}-fuente: ${families[t.fuente] ?? "system-ui"}, system-ui, sans-serif;`);
  css.push(`  --texto-${n}-peso: ${t.peso};`);
  // Text in rem so it follows the browser's font size and zoom up to 200 %.
  css.push(`  --texto-${n}-tamano: ${rem(t.tamano)};`);
  css.push(`  --texto-${n}-linea: ${rem(t.linea)};`);
  css.push(`  --texto-${n}-interletrado: ${t["interletrado-em"] ?? 0}em;`);
  // Optical size fixed: with "auto" WebKit and Chromium pick different ones. The approved screens were drawn
  // with the font's default optical size, 14 (measured against 01-bienvenida.png).
  if (t.fuente === "Bricolage Grotesque") css.push(`  --texto-${n}-opsz: 14;`);
}
css.push("}");
writeFileSync(join(out, "tokens.css"), header("docs/diseno/app/tokens-app.json") + css.join("\n") + "\n");
const colors = Object.fromEntries(Object.entries(tokens.color).map(([k, v]) => [camel(k), v]));
writeFileSync(
  join(out, "tokens.ts"),
  header("docs/diseno/app/tokens-app.json") +
    `export const tokens = ${JSON.stringify(tokens, null, 2)} as const;\n\n` +
    `export const colors = ${JSON.stringify(colors, null, 2)} as const;\n\n` +
    `export type ColorName = keyof typeof tokens.color;\n`,
);

// ---- Mosaic ----
const mosaic = JSON.parse(readFileSync(join(docs, "app/animacion/teselas.json"), "utf8"));
writeFileSync(
  join(out, "mosaic.ts"),
  header("docs/diseno/app/animacion/teselas.json") +
    `import type { MosaicData } from "../mosaic-types";\n\n` +
    `export const mosaicData: MosaicData = ${JSON.stringify(mosaic, null, 2)};\n`,
);
const bezier = (c) => `cubic-bezier(${c.join(", ")})`;
const transformOf = (prop, v) => (prop === "rotacion" ? `rotate(${v}deg)` : `scale(${v})`);
const m = [];
// Shapes turn and scale around the tile centre (50, 50), in the tile's own units. WebKit needs both.
m.push(".mosaic-tile-motion { transform-box: view-box; transform-origin: 50px 50px; }");
const e = mosaic.entrada;
m.push(`@keyframes mosaic-entrada { from { transform: rotate(${e.desdeGrados}deg); } to { transform: rotate(${e.hastaGrados}deg); } }`);
m.push(
  `.mosaic-entrada { animation: mosaic-entrada ${e.duracion}s ${bezier(e.curva)} backwards; ` +
    `animation-delay: var(--entrada-retardo, 0s); }`,
);
for (const [name, loop] of Object.entries(mosaic.bucles)) {
  // Same key values share one keyframe selector; the curve then applies to each segment between keys.
  const frames = loop.claves.map(([p, v]) => `  ${+(p * 100).toFixed(4)}% { transform: ${transformOf(loop.propiedad, v)}; }`);
  m.push(`@keyframes mosaic-${kebab(name)} {\n${frames.join("\n")}\n}`);
  const before = loop.antesDelRetardo !== undefined ? ` transform: ${transformOf(loop.propiedad, loop.antesDelRetardo)};` : "";
  m.push(
    `.mosaic-${kebab(name)} {${before} animation: mosaic-${kebab(name)} ${loop.duracion}s ${bezier(mosaic.curvaBucles)} infinite; ` +
      `animation-delay: var(--bucle-retardo, 0s); }`,
  );
}
const loops = Object.keys(mosaic.bucles).map((n) => `.mosaic-paused .mosaic-${kebab(n)}`).join(", ");
m.push(`${loops} { animation-play-state: paused; }`);
m.push(".mosaic-hidden .mosaic-tile-motion { animation-play-state: paused; }");
const all = [".mosaic-entrada", ...Object.keys(mosaic.bucles).map((n) => `.mosaic-${kebab(n)}`)].join(", ");
// Reduce motion: no entrance and no loops; the resting state of second 1.4 is what CSS shows without animation.
m.push(`@media (prefers-reduced-motion: reduce) { ${all} { animation: none; } }`);
writeFileSync(join(out, "mosaic.css"), header("docs/diseno/app/animacion/teselas.json") + m.join("\n") + "\n");

// ---- Brand and icons: copied, never redrawn ----
const copies = [
  ["logos/mikraal-logo-horizontal-morado.svg", "brand/logo-horizontal-morado.svg"],
  ["logos/mikraal-simbolo-morado.svg", "brand/simbolo-morado.svg"],
  ["app/pluma.svg", "brand/pluma.svg"],
  ["app/iconos/icono-192.png", "icons/icono-192.png"],
  ["app/iconos/icono-512.png", "icons/icono-512.png"],
  ["app/iconos/icono-mascara-512.png", "icons/icono-mascara-512.png"],
  ["app/iconos/apple-touch-icon-180.png", "icons/apple-touch-icon-180.png"],
];
for (const [from, to] of copies) {
  mkdirSync(dirname(join(publicDir, to)), { recursive: true });
  copyFileSync(join(docs, from), join(publicDir, to));
}
console.log("generated tokens, mosaic and brand files");
