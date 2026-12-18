import { test } from "node:test";
import assert from "node:assert/strict";
import { leerEnv, leerPeticion, normalizarRuta, normalizarUrl } from "./bru.mjs";

test("normaliza urls de Bruno y rutas del contrato al mismo formato", () => {
  assert.equal(normalizarUrl("{{url}}/v1/familia/hijos/{{hija_id}}?x=1"), "/v1/familia/hijos/{}");
  assert.equal(normalizarRuta("/v1/familia/hijos/{hijaId}"), "/v1/familia/hijos/{}");
  assert.equal(normalizarUrl("{{url}}/salud"), "/salud");
});

test("una petición sin assert ni tests no cuenta", () => {
  const sin = "meta {\n  name: x\n}\n\nget {\n  url: {{url}}/salud\n  body: none\n}\n";
  assert.deepEqual(leerPeticion(sin), { metodo: "GET", ruta: "/salud", comprueba: false });
  const vacio = sin + "\nassert {\n}\n\ntests {\n  // nada\n}\n";
  assert.equal(leerPeticion(vacio).comprueba, false);
  assert.equal(leerPeticion(sin + "\nassert {\n  res.status: eq 200\n}\n").comprueba, true);
  assert.equal(leerPeticion(sin + "\ntests {\n  test(\"a\", function () { expect(1).to.equal(1); });\n}\n").comprueba, true);
});

test("lo que no es una petición HTTP se ignora", () => {
  assert.equal(leerPeticion("meta {\n  name: carpeta\n}\n"), null);
});

test("lee el .env", () => {
  assert.deepEqual(leerEnv("# c\nA=1\nB = \"dos\"\n\nC='3'\n"), { A: "1", B: "dos", C: "3" });
});
