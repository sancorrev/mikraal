#!/usr/bin/env node
// make bruno-coverage: every contract operation has at least one Bruno request with checks.
//   - contracts/generated/family.yaml -> family collection
//   - contracts/generated/kraal.yaml  -> kraal collection
//   - contracts/openapi/dev.yaml      -> any collection (local profile only)
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { operations, requests } from "./bru.mjs";

const bruno = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(bruno, "..");

const collections = Object.fromEntries(["family", "kraal", "journeys"].map((c) => [c, requests(join(bruno, c))]));
const requirements = [
  { contract: "contracts/generated/family.yaml", in: ["family"] },
  { contract: "contracts/generated/kraal.yaml", in: ["kraal"] },
  { contract: "contracts/openapi/dev.yaml", in: ["family", "kraal", "journeys"] },
];

let missing = 0;
let total = 0;
for (const { contract, in: where } of requirements) {
  for (const op of operations(join(root, contract))) {
    total++;
    const covering = where.flatMap((c) => collections[c].map((p) => ({ ...p, c })))
      .filter((p) => p.method === op.method && p.route === op.route && p.checks);
    if (covering.length === 0) {
      missing++;
      console.error(`MISSING  ${op.method} ${op.original} (${op.id}) from ${contract} in ${where.join(" or ")}`);
    }
  }
}

const unchecked = Object.entries(collections).flatMap(([c, ps]) => ps.filter((p) => !p.checks).map((p) => `${c}/${p.file}`));
for (const f of unchecked) console.error(`NO CHECKS  ${f}`);

const totalRequests = Object.values(collections).reduce((n, ps) => n + ps.length, 0);
console.log(`${total - missing}/${total} operations with a request; ${totalRequests} requests in total.`);
if (missing > 0 || unchecked.length > 0) process.exit(1);
