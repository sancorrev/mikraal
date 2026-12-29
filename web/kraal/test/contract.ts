import { readFileSync } from "node:fs";
import Ajv2020, { type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { parse } from "yaml";
import { FakeProblem, type FakeAnswer } from "@/lib/fake/operation";
import type { PersonaId, Scenario } from "@/lib/fake/simulation";
import { answer } from "@/lib/fake/server";
import { worldOf, type World } from "@/lib/fake/world";

/** Checks what the invented server answers, and what it is sent, against `contracts/generated/kraal.yaml`. */

const CONTRACT = parse(readFileSync(new URL("../../../contracts/generated/kraal.yaml", import.meta.url), "utf8"));
const ID = "kraal.yaml";

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(CONTRACT, ID);

const pointer = (parts: string[]) => parts.map((part) => encodeURIComponent(part.replaceAll("~", "~0").replaceAll("/", "~1"))).join("/");
const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/;

const segments = (path: string) => path.split("/");
/** The path of the contract, `/v1/kraal/members/{id}`, whatever its parameters are called. */
const pathOf = (path: string): string | undefined =>
  Object.keys(CONTRACT.paths).find((known) => {
    const [ours, theirs] = [segments(path), segments(known)];
    return ours.length === theirs.length && theirs.every((part, at) => (part.startsWith("{") ? UUID.test(ours[at]!) : part === ours[at]));
  });

const compiled = new Map<string, ValidateFunction>();
function problemsOf(parts: string[], value: unknown): string[] {
  const ref = `${ID}#/${pointer(parts)}`;
  const validate = compiled.get(ref) ?? ajv.compile({ $ref: ref });
  compiled.set(ref, validate);
  return validate(value) ? [] : (validate.errors ?? []).map(({ instancePath, message }) => `${instancePath} ${message}`);
}

interface Ask {
  persona?: PersonaId;
  scenario?: Scenario;
  world: World;
  body?: unknown;
  query?: Record<string, string>;
}

let worlds = 0;
export const newWorld = () => worldOf(`test-${worlds++}`);

/** Asks the invented server, and fails if the question or the answer is not the contract's. */
export function ask<T = unknown>(method: string, path: string, { persona = "group-coordinator", scenario = "normal", world, body, query }: Ask): T {
  const known = pathOf(path);
  if (!known) throw new Error(`${path} is not in the contract`);
  const operation = ["paths", known, method.toLowerCase()];
  if (body !== undefined) expectNone(problemsOf([...operation, "requestBody", "content", "application/json", "schema"], body), `sent to ${path}`);
  const given: FakeAnswer = answer(method, path, { persona, scenario, world, body, query: new URLSearchParams(query), origin: "http://localhost" });
  const plain = given.body === undefined ? undefined : JSON.parse(JSON.stringify(given.body));
  const { status = 200 } = given;
  if (plain !== undefined) {
    expectNone(problemsOf([...operation, "responses", String(status), "content", "application/json", "schema"], plain), `answered by ${path}`);
  }
  return plain as T;
}

function expectNone(problems: string[], where: string) {
  if (problems.length > 0) throw new Error(`Not as the contract says, ${where}:\n${problems.join("\n")}`);
}

/** The `code` of the problem it answers with. */
export function refusal(call: () => unknown): string {
  try {
    call();
  } catch (error) {
    if (error instanceof FakeProblem) return error.code;
    throw error;
  }
  throw new Error("It was not refused");
}
