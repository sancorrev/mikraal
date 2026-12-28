import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { totp } from "./totp";

/**
 * What the group does, through its API, for the tests of the family app. And a made-up family ready to use, as the Bruno
 * journeys 04 and 05 make it, so each test has its own and the seed stays as it is. Everything here is local.
 * It is outside both applications on purpose: neither of them, tests included, calls the other's API.
 */
export const BACKEND = process.env.MIKRAAL_API_URL ?? "http://localhost:8080";
const REALM = "http://localhost:8180/realms/mikraal";
export const BREZO = "019af232-b201-75ae-ba82-4d79846cb045";
const MARTA = "marta.gil@example.com";
const IRENE = "irene.molina@example.com";

const env = readFileSync(join(__dirname, "../../.env"), "utf8");
export const setting = (name: string) => {
  const value = env.match(new RegExp(`^${name}=(.+)$`, "m"))?.[1]?.trim();
  if (!value) throw new Error(`Missing ${name} in .env: run make up`);
  return value;
};

export const SEED_PASSWORD = setting("SEED_PASSWORD");

export async function call<T>(method: string, url: string, token: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Mikraal-App": "0.1.0" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${new URL(url).pathname}: ${response.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

async function token(form: Record<string, string>) {
  const response = await fetch(`${REALM}/protocol/openid-connect/token`, { method: "POST", body: new URLSearchParams(form) });
  if (!response.ok) throw new Error(`The provider's token: ${response.status} ${await response.text()}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

const signedIn = new Map<string, { token: string; at: number }>();
/** The provider takes each code once, so whoever has just signed in is reused. */
async function staff(username: string) {
  const known = signedIn.get(username);
  if (known && Date.now() - known.at < 120_000) return known.token;
  const fresh = await token({ grant_type: "password", client_id: "bruno", username, password: SEED_PASSWORD, totp: totp(setting("SEED_TOTP")), scope: "openid" });
  await call("PUT", `${BACKEND}/v1/session/context`, fresh, { groupId: BREZO });
  signedIn.set(username, { token: fresh, at: Date.now() });
  return fresh;
}

export interface Child {
  id: string;
  name: string;
}
export interface Family {
  email: string;
  surnames: string;
  children: Child[];
  token: string;
  /** Asks the backend as the app of this person would. */
  ask: <T>(path: string) => Promise<T>;
}

export interface Mother {
  email: string;
  surnames: string;
  token: string;
}

/** An account of a mother, in no group yet. */
export async function newMother(): Promise<Mother> {
  const suffix = randomUUID().slice(0, 8);
  const email = `inside-${suffix}@example.com`;
  const surnames = `Prueba ${suffix}`;
  const service = await token({ grant_type: "client_credentials", client_id: "mikraal-backend", client_secret: setting("KEYCLOAK_BACKEND_SECRET") });
  await call("POST", `${REALM.replace("/realms/", "/admin/realms/")}/users`, service, {
    username: email,
    email,
    emailVerified: true,
    enabled: true,
    firstName: "Madre",
    lastName: surnames,
    credentials: [{ type: "password", value: SEED_PASSWORD, temporary: false }],
  });
  const mother = await token({ grant_type: "password", client_id: "bruno", username: email, password: SEED_PASSWORD, scope: "openid" });
  const terms = await call<{ version: string }>("GET", `${BACKEND}/v1/terms/current`, mother);
  await call("POST", `${BACKEND}/v1/accounts`, mother, { id: uuidv7(), adult: true, termsVersion: terms.version });
  await call("PATCH", `${BACKEND}/v1/accounts/me`, mother, { name: "Madre", surnames });
  return { email, surnames, token: mother };
}

/** She asks for a place in Brezo for a child: in the troop, unless another birth date says otherwise. */
export async function apply({ surnames, token: mother }: Mother, name: string, birthDate = "2014-04-04"): Promise<string> {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/enrollments`, mother, {
    id,
    groupId: BREZO,
    forWhom: "child",
    member: { name, surnames, birthDate },
    guardians: [{ name: "Madre", surnames, relationship: "mother", isMe: true }],
    emergencyContact: { name: `Abuela ${surnames}`, phone: "+34 600 000 000" },
  });
  await call("POST", `${BACKEND}/v1/family/enrollments/${id}/submit`, mother);
  return id;
}

/** A mother with her children already admitted in Brezo. Troop, all of them: its coordination is Irene. */
export async function newFamily(...names: string[]): Promise<Family> {
  const applicant = await newMother();
  const { email, surnames, token: mother } = applicant;
  const children: Child[] = [];
  for (const name of names) {
    const id = await apply(applicant, name);
    const admitted = await call<{ memberId: string }>("POST", `${BACKEND}/v1/kraal/enrollments/${id}/admit`, await staff(MARTA), { confirmOverCapacity: true });
    children.push({ id: admitted.memberId, name });
  }
  await call("PUT", `${BACKEND}/v1/session/context`, mother, { groupId: BREZO });
  return { email, surnames, children, token: mother, ask: (path) => call("GET", `${BACKEND}${path}`, mother) };
}

export interface Overview {
  documents: { type: { id: string; name: string; documentClass: string; answerKind?: string }; status: string; openRequest?: { id: string }; signature?: { id: string; answer: string } }[];
}
export const overview = (family: Family, child: Child) => family.ask<Overview>(`/v1/family/children/${child.id}/documents`);

/** The troop's coordination decides on what the family sent. */
export const rejectRequest = async (id: string, familyMessage: string) => call("POST", `${BACKEND}/v1/kraal/change-requests/${id}/reject`, await staff(IRENE), { familyMessage });
export const approveRequest = async (id: string) => call("POST", `${BACKEND}/v1/kraal/change-requests/${id}/approve`, await staff(IRENE));

/** The group's coordination changes what a guardian can do. */
export async function changeRights(child: Child, rights: string[]) {
  const marta = await staff(MARTA);
  const record = await call<{ guardians: { personId: string }[] }>("GET", `${BACKEND}/v1/kraal/members/${child.id}`, marta);
  await call("PUT", `${BACKEND}/v1/kraal/members/${child.id}/guardians/${record.guardians[0]!.personId}/rights`, marta, { rights, reason: "Made-up custody ruling" });
}

export function uuidv7() {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(13, 16)}-${random.slice(16, 20)}-${random.slice(20)}`;
}
