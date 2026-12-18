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
