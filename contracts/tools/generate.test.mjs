import { test } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, readContracts } from "./generate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

test("the real contracts generate family and kraal without errors", () => {
  const { errors, result } = generate(readContracts(join(here, "..", "openapi")));
  assert.deepEqual(errors, []);
  assert.ok(result.family.paths["/health"], "health is common");
  assert.ok(result.kraal.paths["/health"], "health is common");
});

test("family.yaml has no kraal path or type", () => {
  const { errors, result } = generate(readContracts(join(here, "fixtures", "valid")));
  assert.deepEqual(errors, []);
  const paths = Object.keys(result.family.paths);
  assert.ok(paths.includes("/v1/family/children"));
  assert.ok(paths.every((r) => !r.startsWith("/v1/kraal")), paths.join(", "));
  const types = Object.values(result.family.components.schemas ?? {});
  assert.ok(types.every((t) => t["x-public"] !== "kraal"));
  assert.ok(!result.family.components.schemas.KraalRecord);
  assert.ok(result.kraal.components.schemas.KraalRecord);
  assert.ok(!result.kraal.components.schemas.FamilyChild);
  assert.ok(!paths.includes("/v1/dev/clock"), "development ones are left out");
});

test("a family operation that uses a kraal type fails", () => {
  const { errors } = generate(readContracts(join(here, "fixtures", "leak")));
  assert.ok(errors.some((e) => e.includes("uses type KraalRecord, which is kraal")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("must start with /v1/family/")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("has no x-public")), errors.join("\n"));
});

test("a family operation without the version header or the 426 fails", () => {
  const { errors } = generate(readContracts(join(here, "fixtures", "no-version")));
  assert.ok(errors.some((e) => e.includes("does not declare the Mikraal-App header")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("does not declare the 426 response")), errors.join("\n"));
});

test("a text cut by a comma, a reference in quotes and a stray key fail, and say where", () => {
  const { errors } = generate(readContracts(join(here, "fixtures", "badly-written")));
  assert.deepEqual(errors, [
    "groups.yaml: paths./v1/kraal/members.get.responses.200 has «by name» with nothing: a text with commas inside { } goes in quotes",
    'groups.yaml: components.schemas.KraalRecord.properties.summary should be a type and is "{ $ref: \\"#/components/schemas/Other\\" }"',
    "groups.yaml: components.schemas.KraalRecord.properties.name has «cleaned» with nothing: a text with commas inside { } goes in quotes",
    "groups.yaml: components.schemas.KraalRecord.properties.note has an unknown key «note»",
    'groups.yaml: components.schemas.KraalRecord.properties.list.items should be a type and is "#/components/schemas/Other"',
  ]);
});

const catalog = {
  codes: {
    unauthenticated: { status: 401, audience: "common", package: "00", description: "a" },
    "app-version-unsupported": { status: 426, audience: "family", package: "01", description: "b" },
    "internal-note-locked": { status: 409, audience: "kraal", package: "05", description: "c" },
  },
};

test("each API receives the common error codes and its own", () => {
  const { errors, result } = generate(readContracts(join(here, "fixtures", "valid")), catalog);
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(result.family["x-error-codes"]), ["unauthenticated", "app-version-unsupported"]);
  assert.deepEqual(Object.keys(result.kraal["x-error-codes"]), ["unauthenticated", "internal-note-locked"]);
  assert.equal(result.family["x-error-codes"]["app-version-unsupported"].status, 426);
});

test("a badly written error catalog fails", () => {
  const bad = {
    codes: {
      "With Capitals": { status: 400, audience: "common", package: "00", description: "x" },
      "no-status": { audience: "common", package: "00", description: "x" },
      "odd-audience": { status: 400, audience: "everyone", package: "00", description: "x" },
      "no-description": { status: 400, audience: "common", package: "00" },
    },
  };
  const { errors } = generate(readContracts(join(here, "fixtures", "valid")), bad);
  for (const c of ["With Capitals", "no-status", "odd-audience", "no-description"]) {
    assert.ok(errors.some((e) => e.includes(c)), `${c}: ${errors.join("\n")}`);
  }
});

test("the real error catalog is valid", async () => {
  const { readCatalog } = await import("./generate.mjs");
  const { errors } = generate(readContracts(join(here, "..", "openapi")), readCatalog(join(here, "..", "errors.yaml")));
  assert.deepEqual(errors, []);
});
