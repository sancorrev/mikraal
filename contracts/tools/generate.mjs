// Generates contracts/generated/family.yaml and kraal.yaml from contracts/openapi/*.yaml.
//
// Rules (they fail with a clear message):
//   - Every operation carries x-public: family, kraal, common or dev.
//   - family only under /v1/family/**, kraal only under /v1/kraal/**, dev only under /v1/dev/**;
//     common outside those three.
//   - Every type (components.schemas) carries x-public, and its name is unique across all files.
//   - An operation of one audience only uses types of that audience or common ones: a kraal type never
//     reaches family.yaml, and vice versa.
//   - dev operations go to no generated file.
//   - Every family operation declares the Mikraal-App header (#/components/parameters/AppVersion) and the
//     426 response: there are installed apps that do not update.
//   - Nothing is cut or turned into text by how the YAML is written (written.mjs).
//   - The contracts/errors.yaml catalog is valid; each API receives in x-error-codes the common ones and its own.
//
// Usage: node generate.mjs [--check] [--source dir] [--target dir] [--errors file]
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { badlyWritten } from "./written.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const METHODS = ["get", "put", "post", "delete", "patch", "head", "options"];
const SECTIONS = ["schemas", "responses", "parameters", "requestBodies", "headers"];
const PREFIXES = { family: "/v1/family/", kraal: "/v1/kraal/", dev: "/v1/dev/" };

export function readContracts(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => ({ file: f, doc: YAML.parse(readFileSync(join(dir, f), "utf8")) }));
}

export function readCatalog(file) {
  return YAML.parse(readFileSync(file, "utf8"));
}

function validateCatalog(catalog, errors) {
  for (const [code, c] of Object.entries(catalog?.codes ?? {})) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(code)) errors.push(`errors.yaml: «${code}» is not kebab-case`);
    if (!Number.isInteger(c?.status) || c.status < 400 || c.status > 599) errors.push(`errors.yaml: ${code} without an HTTP error status`);
    if (!["common", "family", "kraal"].includes(c?.audience)) errors.push(`errors.yaml: ${code} with an invalid audience`);
    if (!c?.description) errors.push(`errors.yaml: ${code} without description`);
    if (!c?.package) errors.push(`errors.yaml: ${code} without package`);
  }
}

function codesFor(catalog, audience) {
  return Object.fromEntries(Object.entries(catalog?.codes ?? {})
    .filter(([, c]) => c.audience === "common" || c.audience === audience)
    .map(([code, c]) => [code, { status: c.status, description: c.description, ...(c.retired ? { retired: c.retired } : {}) }]));
}

export function generate(contracts, catalog = { codes: {} }) {
  const errors = [];
  validateCatalog(catalog, errors);
  errors.push(...badlyWritten("errors.yaml", catalog));
  const components = Object.fromEntries(SECTIONS.map((s) => [s, {}]));
  const originOf = {};
  const operations = [];
  let securitySchemes = {};

  for (const { file, doc } of contracts) {
    errors.push(...badlyWritten(file, doc));
    for (const section of SECTIONS) {
      for (const [name, value] of Object.entries(doc.components?.[section] ?? {})) {
        const key = `${section}/${name}`;
        if (components[section][name] && originOf[key] !== file) {
          errors.push(`${key} is defined in ${originOf[key]} and in ${file}`);
        }
        if (section === "schemas" && !value["x-public"]) {
          errors.push(`${file}: type ${name} has no x-public`);
        }
        components[section][name] = value;
        originOf[key] = file;
      }
    }
    securitySchemes = { ...securitySchemes, ...(doc.components?.securitySchemes ?? {}) };
    for (const [path, item] of Object.entries(doc.paths ?? {})) {
      for (const method of METHODS) {
        const op = item[method];
        if (!op) continue;
        const audience = op["x-public"];
        const name = `${file}: ${method.toUpperCase()} ${path}`;
        if (!["family", "kraal", "common", "dev"].includes(audience)) {
          errors.push(`${name} has no valid x-public`);
          continue;
        }
        const prefix = PREFIXES[audience];
        if (prefix && !path.startsWith(prefix)) {
          errors.push(`${name} is ${audience} and must start with ${prefix}`);
        }
        if (audience === "common" && Object.values(PREFIXES).some((p) => path.startsWith(p))) {
          errors.push(`${name} is common and cannot be under ${path.split("/").slice(0, 3).join("/")}`);
        }
        if (audience === "family") {
          const parameters = [...(item.parameters ?? []), ...(op.parameters ?? [])];
          if (!parameters.some((p) => p?.$ref === "#/components/parameters/AppVersion")) {
            errors.push(`${name} does not declare the Mikraal-App header (#/components/parameters/AppVersion)`);
          }
          if (!op.responses?.["426"]) errors.push(`${name} does not declare the 426 response (unsupported version)`);
        }
        operations.push({ file, path, method, op, item, audience, name });
      }
    }
  }

  const result = {};
  for (const audience of ["family", "kraal"]) {
    const paths = {};
    const used = Object.fromEntries(SECTIONS.map((s) => [s, new Set()]));
    for (const o of operations.filter((o) => o.audience === audience || o.audience === "common")) {
      paths[o.path] ??= {};
      if (o.item.parameters) paths[o.path].parameters = o.item.parameters;
      paths[o.path][o.method] = o.op;
      for (const ref of references(o.op, components)) {
        const [section, name] = ref;
        used[section].add(name);
        const type = components[section][name];
        const its = type?.["x-public"];
        if (section === "schemas" && its && its !== audience && its !== "common") {
          errors.push(`${o.name} (${audience}) uses type ${name}, which is ${its}`);
        }
        if (!type) errors.push(`${o.name} uses #/components/${section}/${name}, which does not exist`);
      }
      for (const inlineType of inlineTypes(o.op)) {
        if (inlineType !== audience && inlineType !== "common") {
          errors.push(`${o.name} (${audience}) declares an inline ${inlineType} type`);
        }
      }
    }
    const out = { securitySchemes };
    for (const s of SECTIONS) {
      const names = [...used[s]].sort();
      if (names.length) out[s] = Object.fromEntries(names.map((n) => [n, components[s][n]]));
    }
    result[audience] = {
      openapi: "3.1.0",
      info: {
        title: `mikraal · ${audience === "family" ? "family app API" : "kraal web API"}`,
        version: "1",
        description: `GENERATED by make contracts from contracts/openapi. Do not edit by hand.`,
      },
      security: [{ oidc: [] }, { session: [] }],
      paths: Object.fromEntries(Object.keys(paths).sort().map((r) => [r, paths[r]])),
      components: out,
      "x-error-codes": codesFor(catalog, audience),
    };
  }
  return { errors, result };
}

/** #/components/... references reachable from a node, following those of the components themselves. */
function references(node, components, seen = new Set()) {
  const r = [];
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    for (const [k, v] of Object.entries(n)) {
      if (k === "$ref" && typeof v === "string" && v.startsWith("#/components/")) {
        const [, , section, name] = v.split("/");
        const key = `${section}/${name}`;
        if (!seen.has(key)) {
          seen.add(key);
          r.push([section, name]);
          walk(components[section]?.[name]);
        }
      } else {
        walk(v);
      }
    }
  };
  walk(node);
  return r;
}

function inlineTypes(node) {
  const r = [];
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    if (typeof n["x-public"] === "string" && n.type) r.push(n["x-public"]);
    Object.values(n).forEach(walk);
  };
  walk(node.requestBody);
  walk(node.responses);
  walk(node.parameters);
  return r;
}

function main() {
  const args = process.argv.slice(2);
  const option = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
  const source = option("--source", join(root, "openapi"));
  const target = option("--target", join(root, "generated"));
  const check = args.includes("--check");
  const errorCatalog = option("--errors", join(root, "errors.yaml"));
  const { errors, result } = generate(readContracts(source), readCatalog(errorCatalog));
  if (errors.length) {
    console.error("The contracts are not valid:\n  - " + errors.join("\n  - "));
    process.exit(1);
  }
  if (!existsSync(target)) mkdirSync(target, { recursive: true });
  let different = 0;
  for (const [audience, doc] of Object.entries(result)) {
    const file = join(target, `${audience}.yaml`);
    const text = "# GENERATED by `make contracts`. Do not edit: change contracts/openapi/*.yaml.\n" +
      YAML.stringify(doc, { lineWidth: 0, aliasDuplicateObjects: false });
    if (check) {
      if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
        console.error(`${file} is out of date: run make contracts`);
        different++;
      }
    } else {
      writeFileSync(file, text);
      console.log(`${file}: ${Object.keys(doc.paths).length} paths`);
    }
  }
  if (different) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
