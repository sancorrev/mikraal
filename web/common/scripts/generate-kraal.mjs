// Generates what the kraal web takes from docs/diseno, next to what generate.mjs does for the families app.
// It looks like the app: its colours, corners and texts are the app's.
//  - kraal-tokens.css: every token as a custom property, light and dark
//  - kraal-theme.css: the Tailwind theme made only of those tokens (shadcn/ui is built on it)
//  - kraal-tokens.ts: the resolved values, for the contrast tests
//  - the logo, the icon and the feather, copied untouched into kraal/public
// Sources: app/tokens-app.json (raw colours, corners, texts), tokens-kraal.json (what each one is for in the kraal web)
// and tokens.json (spacing, widths and breakpoints).
// Run with `pnpm generate`. The outputs are git-ignored: change the JSON or SVG and regenerate.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const docs = join(repo, "docs/diseno");
const out = join(here, "../src/generated");
const brand = join(repo, "web/kraal/public/brand");
mkdirSync(out, { recursive: true });
mkdirSync(brand, { recursive: true });

const header = "/* Generated from docs/diseno by web/common/scripts/generate-kraal.mjs. Do not edit. */\n";
const read = (path) => JSON.parse(readFileSync(join(docs, path), "utf8"));
const app = read("app/tokens-app.json");
const kraal = read("tokens-kraal.json");
const base = read("tokens.json");
const rem = (px) => `${+(px / 16).toFixed(4)}rem`;
const block = (selector, lines, indent = "") =>
  `${indent}${selector} {\n${lines.map((line) => `${indent}  ${line}`).join("\n")}\n${indent}}\n`;
const known = (group, name) => {
  if (!(name in group)) throw new Error(`tokens-app.json has no «${name}»`);
  return group[name];
};

// ---- Colours: always one of the app's, or two of them mixed ----
const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const pair = (value) => Math.round(value).toString(16).padStart(2, "0");
function resolveColour(value) {
  if (typeof value === "string") return known(app.color, value).toLowerCase();
  const [from, to] = [channels(known(app.color, value.de)), channels(known(app.color, value.con))];
  return `#${from.map((c, i) => pair(c + ((to[i] - c) * value.parte) / 100)).join("")}`;
}
const THEMES = { light: "claro", dark: "oscuro" };
const colours = Object.fromEntries(
  Object.entries(kraal.color).map(([role, token]) => [
    role,
    Object.fromEntries(
      Object.entries(THEMES).map(([theme, name]) => {
        const alpha = token.opacidad ? pair((token.opacidad[name] * 255) / 100) : "";
        return [theme, resolveColour(token[name]) + alpha];
      }),
    ),
  ]),
);

// ---- Custom properties ----
const themedLines = (theme) => Object.entries(colours).map(([role, value]) => `--${role}: ${value[theme]};`);
const radii = { control: app.radio.control, card: app.radio.tarjeta, panel: app.radio.panel };
const icons = base.size.tokens.filter((t) => t.name.startsWith("icon-"));
const breakpoints = base.layout.tokens.filter((t) => t.name.startsWith("breakpoint-"));
const widths = base.layout.tokens.filter((t) => !t.name.startsWith("breakpoint-"));
const light = [
  ...themedLines("light"),
  ...base.spacing.tokens.map((t) => `--${t.name}: ${t.value};`),
  ...[...icons, ...widths].map((t) => `--${t.name}: ${t.value};`),
  ...Object.entries(radii).map(([name, px]) => `--radius-${name}: ${px}px;`),
  // A minimum, in px: with bigger text the control grows because of its text.
  ...Object.entries(kraal.alto).map(([name, px]) => `--height-${name}: ${px}px;`),
  // This one has a fixed size, so it follows the text for the initials to stay inside.
  ...Object.entries(kraal.tamano).map(([name, px]) => `--size-${name}: ${rem(px)};`),
];
const dark = themedLines("dark");
writeFileSync(
  join(out, "kraal-tokens.css"),
  header +
    block(":root", ["color-scheme: light;", ...light]) +
    block('[data-theme="dark"]', ["color-scheme: dark;", ...dark]) +
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme="light"])', ["color-scheme: dark;", ...dark], "  ")}}\n`,
);

// ---- Tailwind theme: its own palette, scale and breakpoints are removed, so only tokens can be used ----
const theme = [
  "--*: initial;",
  // Not a step of the scale, but `inset-0`, `min-w-0` and the like need it.
  "--spacing-0: 0px;",
  ...Object.keys(colours).map((role) => `--color-${role}: var(--${role});`),
  ...base.spacing.tokens.map((t) => `--spacing-${t.name.replace("space-", "")}: var(--${t.name});`),
  ...[...icons, ...widths].map((t) => `--spacing-${t.name}: var(--${t.name});`),
  ...Object.keys(kraal.alto).map((name) => `--spacing-${name}: var(--height-${name});`),
  ...Object.keys(kraal.tamano).map((name) => `--spacing-${name}: var(--size-${name});`),
  ...Object.keys(radii).map((name) => `--radius-${name}: var(--radius-${name});`),
  "--radius-full: 9999px;",
  // A media query cannot read a custom property: the value itself.
  ...breakpoints.map((t) => `--${t.name}: ${t.value};`),
];
const FONTS = { "Bricolage Grotesque": "var(--font-display)", Inter: "var(--font-sans)" };
const LARGE = 24;
/**
 * Large titles grow at half the pace of the rest, as in the app: 44 px at 100 %, 66 at 200 %. On a phone they stop
 * where a word like «Solicitudes» still fits in a line.
 */
const size = (px) => (px >= LARGE ? `min(${rem(px / 2)} + ${px / 2}px, 16vw)` : rem(px));
const textUtility = ([name, own]) => {
  const style = own.de ? known(app.texto, own.de) : own;
  const lines = [
    `font: ${style.peso} ${size(style.tamano)}/${+(style.linea / style.tamano).toFixed(3)} ${FONTS[style.fuente]};`,
    `letter-spacing: ${style["interletrado-em"] ?? 0}em;`,
  ];
  // Optical size fixed, as in the app: with «auto» each engine picks its own.
  if (style.fuente === "Bricolage Grotesque") lines.push('font-variation-settings: "opsz" 14;');
  if (style.tamano >= LARGE) lines.push("text-wrap: balance;");
  return block(`@utility text-${name}`, lines);
};
// The app's corner: three of 8 and a square one at the bottom right. Buttons, fields and options.
const corner = block("@utility corner", [
  "border-radius: var(--radius-control) var(--radius-control) 0 var(--radius-control);",
]);
writeFileSync(
  join(out, "kraal-theme.css"),
  header + block("@theme inline", theme) + corner + Object.entries(kraal.texto).map(textUtility).join(""),
);

// ---- Values for the tests, and the text style names that tailwind-merge has to know ----
writeFileSync(
  join(out, "kraal-tokens.ts"),
  header +
    `export const kraalColors = ${JSON.stringify(colours, null, 2)} as const;\n\n` +
    `export type KraalColor = keyof typeof kraalColors;\n\n` +
    `export const kraalTextStyles = ${JSON.stringify(Object.keys(kraal.texto))} as const;\n`,
);

// ---- Logo, icon and feather: the app's, never redrawn ----
for (const name of ["mikraal-simbolo-morado.svg", "mikraal-icono-app-morado.svg"]) {
  copyFileSync(join(docs, "logos", name), join(brand, name));
}
copyFileSync(join(docs, "app/pluma.svg"), join(brand, "pluma.svg"));
console.log("generated the kraal tokens, theme and brand files");
