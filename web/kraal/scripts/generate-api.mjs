// Generates the types of the kraal API and its list of error codes from contracts/generated/kraal.yaml, which is
// the source. The outputs are git-ignored: change contracts/openapi/*.yaml, run `make contracts` and regenerate.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";
import { parse } from "yaml";

const here = dirname(fileURLToPath(import.meta.url));
const contract = resolve(here, "../../../contracts/generated/kraal.yaml");
const out = join(here, "../lib/api/generated");
const header = "// Generated from contracts/generated/kraal.yaml by scripts/generate-api.mjs. Do not edit.\n";

/**
 * `ChangeRequestReview.summary` is written in the contract as a quoted text, '{ $ref: "…" }', instead of the reference
 * itself. Until the contract is corrected (S203), a property that is text is read as the YAML it contains.
 */
function readQuotedReferences(schemas) {
  for (const { properties = {} } of Object.values(schemas)) {
    for (const [name, value] of Object.entries(properties)) {
      if (typeof value === "string") properties[name] = parse(value);
    }
  }
}

const document = parse(readFileSync(contract, "utf8"));
readQuotedReferences(document.components.schemas);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "schema.ts"), header + astToString(await openapiTS(document)));
const codes = Object.keys(document["x-error-codes"]);
writeFileSync(join(out, "error-codes.ts"), `${header}export const ERROR_CODES = ${JSON.stringify(codes, null, 2)} as const;\n`);
