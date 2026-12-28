#!/usr/bin/env node
// make bruno [C=collection]: runs the collections against the local environment, in order, with a JUnit report.
// The test passwords come from the root .env and are passed with --env-var (never written into .bru files).
// The report skips headers and bodies so as not to store tokens or personal data.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readEnv } from "./bru.mjs";

const bruno = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(bruno, "..");
const ALL = ["family", "kraal", "journeys"];

const asked = process.argv.slice(2).filter(Boolean);
for (const c of asked) {
  if (!ALL.includes(c)) {
    console.error(`Unknown collection: ${c}. Available: ${ALL.join(", ")}`);
    process.exit(2);
  }
}
const envFile = join(root, ".env");
if (!existsSync(envFile)) {
  console.error("Missing .env in the root: copy it from .env.example (make up does it).");
  process.exit(2);
}
const env = readEnv(readFileSync(envFile, "utf8"));
for (const k of ["SEED_PASSWORD", "SEED_TOTP"]) {
  if (!env[k]) {
    console.error(`Missing ${k} in .env`);
    process.exit(2);
  }
}

const reports = join(bruno, "reports");
mkdirSync(reports, { recursive: true });
const bru = join(bruno, "node_modules", ".bin", "bru");

let failures = 0;
for (const c of asked.length ? asked : ALL) {
  console.log(`\n=== ${c} ===`);
  const r = spawnSync(bru, [
    "run", "-r",
    "--env", "local",
    "--env-var", `seed_password=${env.SEED_PASSWORD}`,
    "--env-var", `seed_totp=${env.SEED_TOTP}`,
    // The backend's local service account replaces the provider's signup form (a new person per run).
    "--env-var", `backend_secret=${env.KEYCLOAK_BACKEND_SECRET ?? ""}`,
    "--noproxy",
    // Session cookies are written in the requests that use them: kept by themselves, they would travel with the tokens.
    "--disable-cookies",
    "--reporter-junit", join(reports, `${c}.xml`),
    "--reporter-skip-all-headers",
    "--reporter-skip-request-body",
    "--reporter-skip-response-body",
  ], { cwd: join(bruno, c), stdio: "inherit" });
  if (r.status !== 0) {
    failures++;
    console.error(`The ${c} collection failed (exit ${r.status ?? r.signal}).`);
  }
}
process.exit(failures ? 1 : 0);
