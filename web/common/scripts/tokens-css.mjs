// tokens.css from docs/diseno/app/tokens-app.json. Used by the apps (generate.mjs) and by the sign-in pages, which are
// Keycloak's (infra/local/keycloak/extension/tools/generate.mjs), so both have the same.
export const kebab = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const rem = (px) => `${+(px / 16).toFixed(4)}rem`;

export function tokensCss(tokens) {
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
  return css.join("\n") + "\n";
}
