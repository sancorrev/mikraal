// Utilidades compartidas por ejecutar.mjs y cobertura.mjs: leer peticiones .bru y operaciones de los contratos.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";

const METODOS = ["get", "post", "put", "patch", "delete"];

/** Todas las peticiones .bru de una colección (sin collection.bru, folder.bru ni entornos). */
export function peticiones(carpeta) {
  const r = [];
  const recorrer = (d) => {
    for (const nombre of readdirSync(d).sort()) {
      const ruta = join(d, nombre);
      if (statSync(ruta).isDirectory()) {
        if (nombre !== "environments" && nombre !== "node_modules") recorrer(ruta);
      } else if (nombre.endsWith(".bru") && nombre !== "collection.bru" && nombre !== "folder.bru") {
        const p = leerPeticion(readFileSync(ruta, "utf8"));
        if (p) r.push({ ...p, fichero: relative(carpeta, ruta) });
      }
    }
  };
  recorrer(carpeta);
  return r;
}

/** Método, ruta normalizada y si tiene comprobaciones. Devuelve null si el fichero no es una petición HTTP. */
export function leerPeticion(texto) {
  const m = texto.match(new RegExp(`^(${METODOS.join("|")})\\s*\\{\\s*\\n\\s*url:\\s*(.+)$`, "m"));
  if (!m) return null;
  return { metodo: m[1].toUpperCase(), ruta: normalizarUrl(m[2].trim()), comprueba: tieneComprobaciones(texto) };
}

/** Un bloque assert o tests con contenido. Una petición sin comprobación no cuenta. */
export function tieneComprobaciones(texto) {
  const bloque = (nombre) => (texto.match(new RegExp(`^${nombre}\\s*\\{\\n([\\s\\S]*?)^\\}`, "m")) ?? [])[1] ?? "";
  const assert = bloque("assert").split("\n").some((l) => /^\s*res\.\S+:\s*\S/.test(l));
  return assert || /\b(test|expect)\s*\(/.test(bloque("tests"));
}

/** {{url}}/v1/familia/hijos/{{hija_id}}?x=1 -> /v1/familia/hijos/{} */
export function normalizarUrl(url) {
  const ruta = url.replace(/^\{\{url\}\}/, "").split("?")[0].split("#")[0];
  return ruta.split("/").map((s) => (/^\{\{[^}]+\}\}$/.test(s) ? "{}" : s)).join("/");
}

/** /v1/familia/hijos/{hijaId} -> /v1/familia/hijos/{} */
export function normalizarRuta(ruta) {
  return ruta.replace(/\{[^}]+\}/g, "{}");
}

/** Operaciones de un contrato OpenAPI: [{ metodo, ruta, id }] */
export function operaciones(ficheroYaml) {
  const doc = parse(readFileSync(ficheroYaml, "utf8"));
  const r = [];
  for (const [ruta, item] of Object.entries(doc.paths ?? {})) {
    for (const metodo of METODOS) {
      if (item[metodo]) r.push({ metodo: metodo.toUpperCase(), ruta: normalizarRuta(ruta), id: item[metodo].operationId, original: ruta });
    }
  }
  return r;
}

/** Lee un .env sencillo (CLAVE=valor, comentarios con #). */
export function leerEnv(texto) {
  const r = {};
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) r[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return r;
}
