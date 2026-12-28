// What YAML accepts but does not say what it seems to (S203). Without quotes, a comma inside { } ends the text and what
// follows becomes another key: `{ description: Original name, cleaned }` is «Original name» plus a «cleaned» with nothing.
// And a reference inside quotes is a text, not a reference.

/** Every key a type uses. A new one is added here on purpose: that is what catches a stray one. */
const SCHEMA_KEYS = new Set([
  "$ref", "type", "format", "description", "example", "default", "enum", "const", "pattern", "required", "properties",
  "additionalProperties", "items", "allOf", "oneOf", "anyOf", "not", "minimum", "maximum", "minLength", "maxLength",
  "minItems", "maxItems", "uniqueItems", "minProperties", "maxProperties",
]);
const SCHEMA_MAPS = new Set(["schemas", "properties"]);
const SCHEMA_LISTS = new Set(["allOf", "oneOf", "anyOf"]);
/** Data, not contract: anything goes, also nothing. */
const FREE = new Set(["example", "default", "enum", "const"]);

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The mistakes of a parsed document, each with the path to it. */
export function badlyWritten(file, doc) {
  const errors = [];
  const at = (path) => `${file}: ${path.join(".")}`;

  const schema = (s, path) => {
    if (typeof s === "boolean") return;
    if (!isObject(s)) return errors.push(`${at(path)} should be a type and is ${JSON.stringify(s)}`);
    for (const k of Object.keys(s)) {
      // One with nothing is told by walk.
      if (s[k] !== null && !SCHEMA_KEYS.has(k) && !k.startsWith("x-")) errors.push(`${at(path)} has an unknown key «${k}»`);
    }
    walk(s, path);
  };

  const walk = (node, path) => {
    if (Array.isArray(node)) return node.forEach((v, i) => (isObject(v) ? walk(v, [...path, i]) : undefined));
    for (const [k, v] of Object.entries(node)) {
      const here = [...path, k];
      // Names of properties never get here: only keywords do.
      if (FREE.has(k)) continue;
      if (v === null) errors.push(`${at(path)} has «${k}» with nothing: a text with commas inside { } goes in quotes`);
      else if (SCHEMA_MAPS.has(k) && isObject(v)) Object.entries(v).forEach(([name, s]) => schema(s, [...here, name]));
      else if (SCHEMA_LISTS.has(k) && Array.isArray(v)) v.forEach((s, i) => schema(s, [...here, i]));
      else if (k === "schema" || k === "items" || k === "additionalProperties" || k === "not") schema(v, here);
      else if (typeof v === "object") walk(v, here);
    }
  };

  walk(doc, []);
  return errors;
}
