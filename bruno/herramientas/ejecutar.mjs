#!/usr/bin/env node
// make bruno [C=coleccion]: ejecuta las colecciones contra el entorno local, en orden, con informe JUnit.
// Las contraseñas de prueba salen del .env de la raíz y se pasan con --env-var (nunca se escriben en .bru).
// El informe omite cabeceras y cuerpos para no guardar tokens ni datos personales.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leerEnv } from "./bru.mjs";

const bruno = join(dirname(fileURLToPath(import.meta.url)), "..");
const raiz = join(bruno, "..");
const TODAS = ["familia", "kraal", "recorridos"];

const pedidas = process.argv.slice(2).filter(Boolean);
for (const c of pedidas) {
  if (!TODAS.includes(c)) {
    console.error(`Colección desconocida: ${c}. Hay: ${TODAS.join(", ")}`);
    process.exit(2);
  }
}
const ficheroEnv = join(raiz, ".env");
if (!existsSync(ficheroEnv)) {
  console.error("Falta .env en la raíz: cópialo de .env.ejemplo (make arriba lo hace).");
  process.exit(2);
}
const env = leerEnv(readFileSync(ficheroEnv, "utf8"));
for (const k of ["SEMILLA_CLAVE", "SEMILLA_TOTP"]) {
  if (!env[k]) {
    console.error(`Falta ${k} en .env`);
    process.exit(2);
  }
}

const informes = join(bruno, "informes");
mkdirSync(informes, { recursive: true });
const bru = join(bruno, "node_modules", ".bin", "bru");

let fallos = 0;
for (const c of pedidas.length ? pedidas : TODAS) {
  console.log(`\n=== ${c} ===`);
  const r = spawnSync(bru, [
    "run", "-r",
    "--env", "local",
    "--env-var", `clave_semilla=${env.SEMILLA_CLAVE}`,
    "--env-var", `totp_semilla=${env.SEMILLA_TOTP}`,
    ...(c === "recorridos" ? ["--env-var", `secreto_backend=${env.KEYCLOAK_BACKEND_SECRETO ?? ""}`] : []),
    "--noproxy",
    "--reporter-junit", join(informes, `${c}.xml`),
    "--reporter-skip-all-headers",
    "--reporter-skip-request-body",
    "--reporter-skip-response-body",
  ], { cwd: join(bruno, c), stdio: "inherit" });
  if (r.status !== 0) {
    fallos++;
    console.error(`La colección ${c} ha fallado (salida ${r.status ?? r.signal}).`);
  }
}
process.exit(fallos ? 1 : 0);
