// Generates what the kraal web takes from docs/diseno, next to what generate.mjs does for the families app.
//  - kraal-tokens.css: every token as a custom property, light and dark, for a finger and for a desktop
//  - kraal-theme.css: the Tailwind theme made only of those tokens (shadcn/ui is built on it)
//  - kraal-tokens.ts: the resolved values, for the contrast tests
//  - the logo and the icon, copied untouched into kraal/public
// Sources: tokens-kraal.json (what each colour is for, sizes, corners and texts), app/tokens-app.json (raw colours of
// the brand) and tokens.json (the brand's orange, spacing and breakpoints).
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

// ---- Colours: one of the brand's or the kraal's own, or two of them mixed ----
const THEMES = { light: "claro", dark: "oscuro" };
const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const pair = (value) => Math.round(value).toString(16).padStart(2, "0");
/** The families app's first, then the brand's, that may have one for each theme, and then the kraal's own. */
function rawColour(name, theme) {
  const own = app.color[name] ?? base.color.tokens.find((token) => token.name === name)?.value[theme] ?? kraal.propio[name]?.valor;
  if (!own) throw new Error(`there is no colour «${name}»`);
  return own.toLowerCase();
}
function resolveColour(value, theme) {
  if (typeof value === "string") return rawColour(value, theme);
  const [from, to] = [channels(rawColour(value.de, theme)), channels(rawColour(value.con, theme))];
  return `#${from.map((c, i) => pair(c + ((to[i] - c) * value.parte) / 100)).join("")}`;
}
const byTheme = (value) => Object.fromEntries(Object.entries(THEMES).map(([theme, name]) => [theme, value(theme, name)]));
const alpha = (token, name) => (token.opacidad ? pair((token.opacidad[name] * 255) / 100) : "");
/** The roles of a group, without its note. */
const rolesOf = (group) => Object.entries(group).filter(([name]) => name !== "nota");
const colours = Object.fromEntries(
  rolesOf(kraal.color).map(([role, token]) => [role, byTheme((theme, name) => resolveColour(token[name], theme) + alpha(token, name))]),
);
const shadows = Object.fromEntries(
  rolesOf(kraal.sombra).map(([role, token]) => [role, byTheme((theme, name) => `${token.forma} ${rawColour(token.de, theme)}${alpha(token, name)}`)]),
);

// ---- Custom properties ----
const breakpoints = base.layout.tokens.filter((t) => t.name.startsWith("breakpoint-"));
const WIDE = `(min-width: ${breakpoints.find((t) => t.name === "breakpoint-tablet").value})`;
/** A mouse or a trackpad, with room. The rest is for fingers, also a tablet with the layout of a desktop. */
const COMPACT = `${WIDE} and (pointer: fine)`;
const media = (query, inner, indent = "") => `${indent}@media ${query} {\n${inner}${indent}}\n`;

const themedLines = (theme) => [
  ...Object.entries(colours).map(([role, value]) => `--${role}: ${value[theme]};`),
  ...Object.entries(shadows).map(([role, value]) => `--shadow-${role}: ${value[theme]};`),
];
const icons = base.size.tokens.filter((t) => t.name.startsWith("icon-"));
const widths = {
  ...Object.fromEntries(base.layout.tokens.filter((t) => !breakpoints.includes(t)).map((t) => [t.name, t.value])),
  ...Object.fromEntries(rolesOf(kraal.ancho).map(([name, { px }]) => [name, `${px}px`])),
};
const heightLines = (mode) => [
  // A minimum, in px: with bigger text the control grows because of its text.
  ...rolesOf(kraal.alto).map(([name, token]) => `--height-${name}: ${token[mode]}px;`),
  ...rolesOf(kraal.relleno).map(([name, token]) => `--padding-${name}: ${token[mode]}px;`),
  // This one has a fixed size, so it follows the text for the initials to stay inside.
  ...rolesOf(kraal.tamano).map(([name, token]) => `--size-${name}: ${rem(token[mode])};`),
];
const light = [
  ...themedLines("light"),
  ...base.spacing.tokens.map((t) => `--${t.name}: ${t.value};`),
  ...icons.map((t) => `--${t.name}: ${t.value};`),
  ...Object.entries(widths).map(([name, value]) => `--${name}: ${value};`),
  ...rolesOf(kraal.radio).map(([name, { px }]) => `--radius-${name}: ${px}px;`),
  ...heightLines("tactil"),
];
const dark = themedLines("dark");
writeFileSync(
  join(out, "kraal-tokens.css"),
  header +
    block(":root", ["color-scheme: light;", ...light]) +
    media(COMPACT, block(":root", heightLines("escritorio"), "  ")) +
    block('[data-theme="dark"]', ["color-scheme: dark;", ...dark]) +
    media("(prefers-color-scheme: dark)", block(':root:not([data-theme="light"])', ["color-scheme: dark;", ...dark], "  ")),
);

// ---- Tailwind theme: its own palette, scale and breakpoints are removed, so only tokens can be used ----
// The names that are not steps of the scale: tailwind-merge does not know they are measures.
const measures = [...icons.map((t) => t.name), ...Object.keys(widths), ...[kraal.alto, kraal.relleno].flatMap((group) => rolesOf(group).map(([name]) => name)), ...rolesOf(kraal.tamano).map(([name]) => name)];
const theme = [
  "--*: initial;",
  // Not a step of the scale, but `inset-0`, `min-w-0` and the like need it.
  "--spacing-0: 0px;",
  ...Object.keys(colours).map((role) => `--color-${role}: var(--${role});`),
  ...Object.keys(shadows).map((role) => `--shadow-${role}: var(--shadow-${role});`),
  ...base.spacing.tokens.map((t) => `--spacing-${t.name.replace("space-", "")}: var(--${t.name});`),
  ...icons.map((t) => `--spacing-${t.name}: var(--${t.name});`),
  ...Object.keys(widths).map((name) => `--spacing-${name}: var(--${name});`),
  ...rolesOf(kraal.alto).map(([name]) => `--spacing-${name}: var(--height-${name});`),
  ...rolesOf(kraal.relleno).map(([name]) => `--spacing-${name}: var(--padding-${name});`),
  ...rolesOf(kraal.tamano).map(([name]) => `--spacing-${name}: var(--size-${name});`),
  ...rolesOf(kraal.radio).map(([name]) => `--radius-${name}: var(--radius-${name});`),
  "--radius-full: 9999px;",
  // A media query cannot read a custom property: the value itself.
  ...breakpoints.map((t) => `--${t.name}: ${t.value};`),
];
const FONTS = { "Bricolage Grotesque": "var(--font-display)", Inter: "var(--font-sans)" };
const LARGE = 24;
/** On a phone, large titles stop where a word like «Solicitudes» still fits in a line. */
const PHONE_LIMIT = 16;
/** Large titles grow at half the pace of the rest, as in the app: 44 px at 100 %, 66 at 200 %. */
const size = (px, limit) => (px >= LARGE ? `min(${rem(px / 2)} + ${px / 2}px, ${limit}vw)` : rem(px));
const textUtility = ([name, style]) => {
  const font = ([px, line], limit = PHONE_LIMIT) => [
    `font: ${style.peso} ${size(px, limit)}/${+(line / px).toFixed(3)} ${FONTS[style.fuente]};`,
    // `font` puts it back to «auto», and with it each engine picks its own.
    ...(style.fuente === "Bricolage Grotesque" ? ['font-variation-settings: "opsz" 14;'] : []),
  ].join(" ");
  return block(`@utility text-${name}`, [
    `letter-spacing: ${style["interletrado-em"] ?? 0}em;`,
    ...(style.fuente === "Bricolage Grotesque" ? ["text-wrap: balance;"] : []),
    font(style.movil),
    // What is written stays large for a finger, also with room.
    `@media ${style.tactil ? COMPACT : WIDE} { ${font(style.escritorio, style["tope-vw"])} }`,
  ]);
};
const texts = rolesOf(kraal.texto);
writeFileSync(
  join(out, "kraal-theme.css"),
  header + block("@theme inline", theme) + `@custom-variant compact (@media ${COMPACT});\n` + texts.map(textUtility).join(""),
);

// ---- Values for the tests, and the names that tailwind-merge has to know ----
writeFileSync(
  join(out, "kraal-tokens.ts"),
  header +
    `export const kraalColors = ${JSON.stringify(colours, null, 2)} as const;\n\n` +
    `export type KraalColor = keyof typeof kraalColors;\n\n` +
    `export const kraalTextStyles = ${JSON.stringify(texts.map(([name]) => name))} as const;\n\n` +
    `/** Heights, widths, paddings and icons: what goes after \`h-\`, \`size-\`, \`w-\` or \`px-\` besides the steps of the scale. */\n` +
    `export const kraalMeasures = ${JSON.stringify(measures)} as const;\n`,
);

// ---- Logo and icon: never redrawn ----
for (const name of ["mikraal-simbolo-morado.svg", "mikraal-simbolo-negativo.svg", "mikraal-icono-app-morado.svg"]) {
  copyFileSync(join(docs, "logos", name), join(brand, name));
}
console.log("generated the kraal tokens, theme and brand files");
