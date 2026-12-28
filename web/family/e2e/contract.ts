import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

/** contracts/generated/family.yaml, the contract of the families app. */
const file = join(__dirname, "../../../contracts/generated/family.yaml");
const contract = parse(readFileSync(file, "utf8")) as { components: { schemas: Record<string, Schema> } };

interface Schema {
  type?: string | string[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  allOf?: Schema[];
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  enum?: unknown[];
  additionalProperties?: boolean;
  $ref?: string;
}

const resolve = (s: Schema): Schema => (s.$ref ? contract.components.schemas[s.$ref.split("/").pop()!]! : s);

/**
 * Checks a value against a schema of the contract: required fields, no fields it does not list, types and enums.
 * Enough to keep the fake data honest; not a full JSON Schema validator.
 */
export function problemsWith(schemaName: string, value: unknown): string[] {
  return collect({ $ref: `#/components/schemas/${schemaName}` }, value, schemaName);
}

function collect(start: Schema, value: unknown, from: string): string[] {
  const problems: string[] = [];
  const walk = (schema: Schema, v: unknown, path: string) => {
    schema = resolve(schema);
    const options = schema.oneOf ?? schema.anyOf;
    if (options) {
      // One of them has to fit; what is wrong is told against the last one.
      const tries = options.map((o) => collect(o, v, path));
      if (!tries.some((t) => t.length === 0)) problems.push(...(tries.at(-1) ?? []));
      return;
    }
    if (Array.isArray(schema.type)) {
      if (v === null && schema.type.includes("null")) return;
      schema = { ...schema, type: schema.type.find((t) => t !== "null") };
    }
    if (schema.type === "null") return void (v === null || problems.push(`${path}: not null`));
    if (schema.allOf) return void schema.allOf.forEach((part) => walk(part, v, path));
    if (schema.enum && !schema.enum.includes(v)) problems.push(`${path}: ${String(v)} is not in the enum`);
    if (schema.type === "array") {
      if (!Array.isArray(v)) return void problems.push(`${path}: not an array`);
      v.forEach((item, i) => schema.items && walk(schema.items, item, `${path}[${i}]`));
    } else if (schema.type === "object" || schema.properties) {
      if (typeof v !== "object" || v === null) return void problems.push(`${path}: not an object`);
      for (const r of schema.required ?? []) if (!(r in v)) problems.push(`${path}.${r}: missing`);
      for (const [k, item] of Object.entries(v)) {
        const p = schema.properties?.[k];
        if (!p) problems.push(`${path}.${k}: not in the contract`);
        else walk(p, item, `${path}.${k}`);
      }
    } else if (schema.type === "integer" && !Number.isInteger(v)) problems.push(`${path}: not an integer`);
    else if (schema.type === "string" && typeof v !== "string") problems.push(`${path}: not a string`);
    else if (schema.type === "boolean" && typeof v !== "boolean") problems.push(`${path}: not a boolean`);
  };
  walk(start, value, from);
  return problems;
}
