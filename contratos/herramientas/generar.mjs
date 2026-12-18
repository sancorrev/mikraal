// Genera contratos/generado/familia.yaml y kraal.yaml a partir de contratos/openapi/*.yaml.
//
// Reglas (fallan con un mensaje claro):
//   - Cada operación lleva x-publico: familia, kraal, comun o dev.
//   - familia solo en /v1/familia/**, kraal solo en /v1/kraal/**, dev solo en /v1/dev/**;
//     comun fuera de esas tres.
//   - Cada tipo (components.schemas) lleva x-publico, y su nombre es único en todos los ficheros.
//   - Una operación de un público solo usa tipos de ese público o comunes: un tipo del kraal nunca
//     llega a familia.yaml, y al revés.
//   - Las operaciones dev no van a ningún fichero generado.
//   - Cada operación de familia declara la cabecera Mikraal-App (#/components/parameters/VersionApp) y la
//     respuesta 426: hay apps instaladas que no se actualizan.
//   - El catálogo contratos/errores.yaml es válido; cada API recibe en x-codigos-error los comunes y los suyos.
//
// Uso: node generar.mjs [--comprobar] [--origen dir] [--destino dir]
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const METODOS = ["get", "put", "post", "delete", "patch", "head", "options"];
const SECCIONES = ["schemas", "responses", "parameters", "requestBodies", "headers"];
const PREFIJOS = { familia: "/v1/familia/", kraal: "/v1/kraal/", dev: "/v1/dev/" };

export function leerContratos(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => ({ fichero: f, doc: YAML.parse(readFileSync(join(dir, f), "utf8")) }));
}

export function leerCatalogo(fichero) {
  return YAML.parse(readFileSync(fichero, "utf8"));
}

function validarCatalogo(catalogo, errores) {
  for (const [codigo, c] of Object.entries(catalogo?.codigos ?? {})) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(codigo)) errores.push(`errores.yaml: «${codigo}» no es kebab-case`);
    if (!Number.isInteger(c?.estado) || c.estado < 400 || c.estado > 599) errores.push(`errores.yaml: ${codigo} sin estado HTTP de error`);
    if (!["comun", "familia", "kraal"].includes(c?.publico)) errores.push(`errores.yaml: ${codigo} con publico no válido`);
    if (!c?.descripcion) errores.push(`errores.yaml: ${codigo} sin descripcion`);
    if (!c?.paquete) errores.push(`errores.yaml: ${codigo} sin paquete`);
  }
}

function codigosPara(catalogo, publico) {
  return Object.fromEntries(Object.entries(catalogo?.codigos ?? {})
    .filter(([, c]) => c.publico === "comun" || c.publico === publico)
    .map(([codigo, c]) => [codigo, { estado: c.estado, descripcion: c.descripcion, ...(c.retirado ? { retirado: c.retirado } : {}) }]));
}

export function generar(contratos, catalogo = { codigos: {} }) {
  const errores = [];
  validarCatalogo(catalogo, errores);
  const componentes = Object.fromEntries(SECCIONES.map((s) => [s, {}]));
  const origenDe = {};
  const operaciones = [];
  let esquemasSeguridad = {};

  for (const { fichero, doc } of contratos) {
    for (const seccion of SECCIONES) {
      for (const [nombre, valor] of Object.entries(doc.components?.[seccion] ?? {})) {
        const clave = `${seccion}/${nombre}`;
        if (componentes[seccion][nombre] && origenDe[clave] !== fichero) {
          errores.push(`${clave} está definido en ${origenDe[clave]} y en ${fichero}`);
        }
        if (seccion === "schemas" && !valor["x-publico"]) {
          errores.push(`${fichero}: el tipo ${nombre} no tiene x-publico`);
        }
        componentes[seccion][nombre] = valor;
        origenDe[clave] = fichero;
      }
    }
    esquemasSeguridad = { ...esquemasSeguridad, ...(doc.components?.securitySchemes ?? {}) };
    for (const [ruta, item] of Object.entries(doc.paths ?? {})) {
      for (const metodo of METODOS) {
        const op = item[metodo];
        if (!op) continue;
        const publico = op["x-publico"];
        const nombre = `${fichero}: ${metodo.toUpperCase()} ${ruta}`;
        if (!["familia", "kraal", "comun", "dev"].includes(publico)) {
          errores.push(`${nombre} no tiene x-publico válido`);
          continue;
        }
        const prefijo = PREFIJOS[publico];
        if (prefijo && !ruta.startsWith(prefijo)) {
          errores.push(`${nombre} es ${publico} y debe empezar por ${prefijo}`);
        }
        if (publico === "comun" && Object.values(PREFIJOS).some((p) => ruta.startsWith(p))) {
          errores.push(`${nombre} es comun y no puede estar bajo ${ruta.split("/").slice(0, 3).join("/")}`);
        }
        if (publico === "familia") {
          const parametros = [...(item.parameters ?? []), ...(op.parameters ?? [])];
          if (!parametros.some((p) => p?.$ref === "#/components/parameters/VersionApp")) {
            errores.push(`${nombre} no declara la cabecera Mikraal-App (#/components/parameters/VersionApp)`);
          }
          if (!op.responses?.["426"]) errores.push(`${nombre} no declara la respuesta 426 (versión no admitida)`);
        }
        operaciones.push({ fichero, ruta, metodo, op, item, publico, nombre });
      }
    }
  }

  const resultado = {};
  for (const publico of ["familia", "kraal"]) {
    const paths = {};
    const usados = Object.fromEntries(SECCIONES.map((s) => [s, new Set()]));
    for (const o of operaciones.filter((o) => o.publico === publico || o.publico === "comun")) {
      paths[o.ruta] ??= {};
      if (o.item.parameters) paths[o.ruta].parameters = o.item.parameters;
      paths[o.ruta][o.metodo] = o.op;
      for (const ref of referencias(o.op, componentes)) {
        const [seccion, nombre] = ref;
        usados[seccion].add(nombre);
        const tipo = componentes[seccion][nombre];
        const suyo = tipo?.["x-publico"];
        if (seccion === "schemas" && suyo && suyo !== publico && suyo !== "comun") {
          errores.push(`${o.nombre} (${publico}) usa el tipo ${nombre}, que es ${suyo}`);
        }
        if (!tipo) errores.push(`${o.nombre} usa #/components/${seccion}/${nombre}, que no existe`);
      }
      for (const tipoEnLinea of tiposEnLinea(o.op)) {
        if (tipoEnLinea !== publico && tipoEnLinea !== "comun") {
          errores.push(`${o.nombre} (${publico}) declara en línea un tipo ${tipoEnLinea}`);
        }
      }
    }
    const components = { securitySchemes: esquemasSeguridad };
    for (const s of SECCIONES) {
      const nombres = [...usados[s]].sort();
      if (nombres.length) components[s] = Object.fromEntries(nombres.map((n) => [n, componentes[s][n]]));
    }
    resultado[publico] = {
      openapi: "3.1.0",
      info: {
        title: `mikraal · API ${publico === "familia" ? "de la app de familias" : "de la web del kraal"}`,
        version: "1",
        description: `GENERADO por make contratos a partir de contratos/openapi. No se edita a mano.`,
      },
      security: [{ oidc: [] }],
      paths: Object.fromEntries(Object.keys(paths).sort().map((r) => [r, paths[r]])),
      components,
      "x-codigos-error": codigosPara(catalogo, publico),
    };
  }
  return { errores, resultado };
}

/** Referencias #/components/... alcanzables desde un nodo, siguiendo las de los propios componentes. */
function referencias(nodo, componentes, vistas = new Set()) {
  const r = [];
  const recorrer = (n) => {
    if (Array.isArray(n)) return n.forEach(recorrer);
    if (!n || typeof n !== "object") return;
    for (const [k, v] of Object.entries(n)) {
      if (k === "$ref" && typeof v === "string" && v.startsWith("#/components/")) {
        const [, , seccion, nombre] = v.split("/");
        const clave = `${seccion}/${nombre}`;
        if (!vistas.has(clave)) {
          vistas.add(clave);
          r.push([seccion, nombre]);
          recorrer(componentes[seccion]?.[nombre]);
        }
      } else {
        recorrer(v);
      }
    }
  };
  recorrer(nodo);
  return r;
}

function tiposEnLinea(nodo) {
  const r = [];
  const recorrer = (n) => {
    if (Array.isArray(n)) return n.forEach(recorrer);
    if (!n || typeof n !== "object") return;
    if (typeof n["x-publico"] === "string" && n.type) r.push(n["x-publico"]);
    Object.values(n).forEach(recorrer);
  };
  recorrer(nodo.requestBody);
  recorrer(nodo.responses);
  recorrer(nodo.parameters);
  return r;
}

function principal() {
  const args = process.argv.slice(2);
  const opcion = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
  const origen = opcion("--origen", join(raiz, "openapi"));
  const destino = opcion("--destino", join(raiz, "generado"));
  const comprobar = args.includes("--comprobar");
  const catalogoErrores = opcion("--errores", join(raiz, "errores.yaml"));
  const { errores, resultado } = generar(leerContratos(origen), leerCatalogo(catalogoErrores));
  if (errores.length) {
    console.error("Los contratos no son válidos:\n  - " + errores.join("\n  - "));
    process.exit(1);
  }
  if (!existsSync(destino)) mkdirSync(destino, { recursive: true });
  let distintos = 0;
  for (const [publico, doc] of Object.entries(resultado)) {
    const fichero = join(destino, `${publico}.yaml`);
    const texto = "# GENERADO por `make contratos`. No editar: cambia contratos/openapi/*.yaml.\n" +
      YAML.stringify(doc, { lineWidth: 0, aliasDuplicateObjects: false });
    if (comprobar) {
      if (!existsSync(fichero) || readFileSync(fichero, "utf8") !== texto) {
        console.error(`${fichero} no está al día: ejecuta make contratos`);
        distintos++;
      }
    } else {
      writeFileSync(fichero, texto);
      console.log(`${fichero}: ${Object.keys(doc.paths).length} rutas`);
    }
  }
  if (distintos) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) principal();
