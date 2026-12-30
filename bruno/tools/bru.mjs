// Utilities shared by run.mjs and coverage.mjs: read .bru requests and the operations of the contracts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";

const METHODS = ["get", "post", "put", "patch", "delete"];

/** Every .bru request of a collection (without collection.bru, folder.bru or environments). */
export function requests(folder) {
  const r = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const path = join(d, name);
      if (statSync(path).isDirectory()) {
        if (name !== "environments" && name !== "node_modules") walk(path);
      } else if (name.endsWith(".bru") && name !== "collection.bru" && name !== "folder.bru") {
        const p = readRequest(readFileSync(path, "utf8"));
        if (p) r.push({ ...p, file: relative(folder, path) });
      }
    }
  };
  walk(folder);
  return r;
}

/** Method, normalised route and whether it has checks. Returns null if the file is not an HTTP request. */
export function readRequest(text) {
  const m = text.match(new RegExp(`^(${METHODS.join("|")})\\s*\\{\\s*\\n\\s*url:\\s*(.+)$`, "m"));
  if (!m) return null;
  return { method: m[1].toUpperCase(), route: normalizeUrl(m[2].trim()), checks: hasChecks(text) };
}

/** An assert or tests block with content. A request without checks does not count. */
export function hasChecks(text) {
  const block = (name) => (text.match(new RegExp(`^${name}\\s*\\{\\n([\\s\\S]*?)^\\}`, "m")) ?? [])[1] ?? "";
  const assert = block("assert").split("\n").some((l) => /^\s*res\.\S+:\s*\S/.test(l));
  return assert || /\b(test|expect)\s*\(/.test(block("tests"));
}

/** {{url}}/v1/family/children/{{child_id}}?x=1 -> /v1/family/children/{}, and {{token}}.ics -> {}.ics */
export function normalizeUrl(url) {
  const route = url.replace(/^\{\{url\}\}/, "").split("?")[0].split("#")[0];
  return route.split("/").map((s) => s.replace(/^\{\{[^}]+\}\}(?=$|\.[a-z]+$)/, "{}")).join("/");
}

/** /v1/family/children/{childId} -> /v1/family/children/{} */
export function normalizeRoute(route) {
  return route.replace(/\{[^}]+\}/g, "{}");
}

/** Operations of an OpenAPI contract: [{ method, route, id }] */
export function operations(yamlFile) {
  const doc = parse(readFileSync(yamlFile, "utf8"));
  const r = [];
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const method of METHODS) {
      if (item[method]) r.push({ method: method.toUpperCase(), route: normalizeRoute(route), id: item[method].operationId, original: route });
    }
  }
  return r;
}

/** Reads a simple .env (KEY=value, comments with #). */
export function readEnv(text) {
  const r = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) r[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return r;
}
