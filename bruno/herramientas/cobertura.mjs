#!/usr/bin/env node
// make bruno-cobertura: cada operación de los contratos tiene al menos una petición de Bruno con comprobaciones.
//   - contratos/generado/familia.yaml -> colección familia
//   - contratos/generado/kraal.yaml   -> colección kraal
//   - contratos/openapi/dev.yaml      -> cualquier colección (solo perfil local)
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { operaciones, peticiones } from "./bru.mjs";

const bruno = join(dirname(fileURLToPath(import.meta.url)), "..");
const raiz = join(bruno, "..");

const colecciones = Object.fromEntries(["familia", "kraal", "recorridos"].map((c) => [c, peticiones(join(bruno, c))]));
const exigencias = [
  { contrato: "contratos/generado/familia.yaml", en: ["familia"] },
  { contrato: "contratos/generado/kraal.yaml", en: ["kraal"] },
  { contrato: "contratos/openapi/dev.yaml", en: ["familia", "kraal", "recorridos"] },
];

let faltan = 0;
let total = 0;
for (const { contrato, en } of exigencias) {
  for (const op of operaciones(join(raiz, contrato))) {
    total++;
    const cubre = en.flatMap((c) => colecciones[c].map((p) => ({ ...p, c })))
      .filter((p) => p.metodo === op.metodo && p.ruta === op.ruta && p.comprueba);
    if (cubre.length === 0) {
      faltan++;
      console.error(`FALTA  ${op.metodo} ${op.original} (${op.id}) de ${contrato} en ${en.join(" o ")}`);
    }
  }
}

const sinComprobar = Object.entries(colecciones).flatMap(([c, ps]) => ps.filter((p) => !p.comprueba).map((p) => `${c}/${p.fichero}`));
for (const f of sinComprobar) console.error(`SIN COMPROBACIONES  ${f}`);

const peticionesTotales = Object.values(colecciones).reduce((n, ps) => n + ps.length, 0);
console.log(`${total - faltan}/${total} operaciones con petición; ${peticionesTotales} peticiones en total.`);
if (faltan > 0 || sinComprobar.length > 0) process.exit(1);
