import { test } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { generar, leerContratos } from "./generar.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));

test("los contratos reales generan familia y kraal sin errores", () => {
  const { errores, resultado } = generar(leerContratos(join(aqui, "..", "openapi")));
  assert.deepEqual(errores, []);
  assert.ok(resultado.familia.paths["/salud"], "la salud es común");
  assert.ok(resultado.kraal.paths["/salud"], "la salud es común");
});

test("familia.yaml no tiene ninguna ruta ni tipo del kraal", () => {
  const { errores, resultado } = generar(leerContratos(join(aqui, "pruebas", "validos")));
  assert.deepEqual(errores, []);
  const rutas = Object.keys(resultado.familia.paths);
  assert.ok(rutas.includes("/v1/familia/hijos"));
  assert.ok(rutas.every((r) => !r.startsWith("/v1/kraal")), rutas.join(", "));
  const tipos = Object.values(resultado.familia.components.schemas ?? {});
  assert.ok(tipos.every((t) => t["x-publico"] !== "kraal"));
  assert.ok(!resultado.familia.components.schemas.FichaKraal);
  assert.ok(resultado.kraal.components.schemas.FichaKraal);
  assert.ok(!resultado.kraal.components.schemas.HijoFamilia);
  assert.ok(!rutas.includes("/v1/dev/reloj"), "las de desarrollo no salen");
});

test("una operación de familia que usa un tipo del kraal falla", () => {
  const { errores } = generar(leerContratos(join(aqui, "pruebas", "fuga")));
  assert.ok(errores.some((e) => e.includes("usa el tipo FichaKraal, que es kraal")), errores.join("\n"));
  assert.ok(errores.some((e) => e.includes("debe empezar por /v1/familia/")), errores.join("\n"));
  assert.ok(errores.some((e) => e.includes("no tiene x-publico")), errores.join("\n"));
});

test("una operación de familia sin la cabecera de versión o sin el 426 falla", () => {
  const { errores } = generar(leerContratos(join(aqui, "pruebas", "sin-version")));
  assert.ok(errores.some((e) => e.includes("no declara la cabecera Mikraal-App")), errores.join("\n"));
  assert.ok(errores.some((e) => e.includes("no declara la respuesta 426")), errores.join("\n"));
});

const catalogo = {
  codigos: {
    "no-autenticado": { estado: 401, publico: "comun", paquete: "00", descripcion: "a" },
    "version-no-admitida": { estado: 426, publico: "familia", paquete: "01", descripcion: "b" },
    "nota-interna-bloqueada": { estado: 409, publico: "kraal", paquete: "05", descripcion: "c" },
  },
};

test("cada API recibe los códigos de error comunes y los suyos", () => {
  const { errores, resultado } = generar(leerContratos(join(aqui, "pruebas", "validos")), catalogo);
  assert.deepEqual(errores, []);
  assert.deepEqual(Object.keys(resultado.familia["x-codigos-error"]), ["no-autenticado", "version-no-admitida"]);
  assert.deepEqual(Object.keys(resultado.kraal["x-codigos-error"]), ["no-autenticado", "nota-interna-bloqueada"]);
  assert.equal(resultado.familia["x-codigos-error"]["version-no-admitida"].estado, 426);
});

test("un catálogo de errores mal escrito falla", () => {
  const malo = {
    codigos: {
      "Con Mayusculas": { estado: 400, publico: "comun", paquete: "00", descripcion: "x" },
      "sin-estado": { publico: "comun", paquete: "00", descripcion: "x" },
      "publico-raro": { estado: 400, publico: "todos", paquete: "00", descripcion: "x" },
      "sin-descripcion": { estado: 400, publico: "comun", paquete: "00" },
    },
  };
  const { errores } = generar(leerContratos(join(aqui, "pruebas", "validos")), malo);
  for (const c of ["Con Mayusculas", "sin-estado", "publico-raro", "sin-descripcion"]) {
    assert.ok(errores.some((e) => e.includes(c)), `${c}: ${errores.join("\n")}`);
  }
});

test("el catálogo real de errores es válido", async () => {
  const { leerCatalogo } = await import("./generar.mjs");
  const { errores } = generar(leerContratos(join(aqui, "..", "openapi")), leerCatalogo(join(aqui, "..", "errores.yaml")));
  assert.deepEqual(errores, []);
});
