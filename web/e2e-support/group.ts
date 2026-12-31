import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { totp } from "./totp";

/**
 * What the group does, through its API. And a made-up family ready to use, as the Bruno
 * journeys 04 and 05 make it, so each test has its own and the seed stays as it is. Everything here is local.
 * It is outside both applications on purpose: neither of them, tests included, calls the other's API.
 */
export const BACKEND = process.env.MIKRAAL_API_URL ?? "http://localhost:8080";
const REALM = "http://localhost:8180/realms/mikraal";
/** The two groups of the seed, each one's coordination, and the section where the made-up members go. */
const BREZO = { id: "019af232-b201-75ae-ba82-4d79846cb045", coordinator: "marta.gil@example.com", troop: "019af232-b205-7355-8064-6c220aedf656", rovers: "019af232-b207-7ad8-962d-759febd4e6c9" };
const DRAGO = { id: "019af232-b225-70da-92cb-9038314e15ad", coordinator: "tomas.rivero@example.com", troop: "019af232-b229-7d33-8c38-275d90ee4d7f", rovers: "019af232-b22b-7228-b636-03c6cf2e88db" };
const GROUPS = { "Brezo 214": BREZO, "Drago 77": DRAGO };
export type GroupName = keyof typeof GROUPS;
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
async function staff(username: string, group = BREZO) {
  const known = signedIn.get(username);
  if (known && Date.now() - known.at < 120_000) return known.token;
  const fresh = await token({ grant_type: "password", client_id: "bruno", username, password: SEED_PASSWORD, totp: totp(setting("SEED_TOTP")), scope: "openid" });
  await call("PUT", `${BACKEND}/v1/session/context`, fresh, { groupId: group.id });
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
  session: string;
  /** Asks the backend as the app of this person would. */
  ask: <T>(path: string) => Promise<T>;
}

export interface Account {
  email: string;
  surnames: string;
  /** What it asks the backend with. */
  session: string;
}

/** Somebody signed up, without a group yet. */
async function newAccount(name: string): Promise<Account> {
  const suffix = randomUUID().slice(0, 8);
  const email = `inside-${suffix}@example.com`;
  const surnames = `Prueba ${suffix}`;
  const service = await token({ grant_type: "client_credentials", client_id: "mikraal-backend", client_secret: setting("KEYCLOAK_BACKEND_SECRET") });
  await call("POST", `${REALM.replace("/realms/", "/admin/realms/")}/users`, service, {
    username: email,
    email,
    emailVerified: true,
    enabled: true,
    firstName: name,
    lastName: surnames,
    credentials: [{ type: "password", value: SEED_PASSWORD, temporary: false }],
  });
  const session = await token({ grant_type: "password", client_id: "bruno", username: email, password: SEED_PASSWORD, scope: "openid" });
  const terms = await call<{ version: string }>("GET", `${BACKEND}/v1/terms/current`, session);
  await call("POST", `${BACKEND}/v1/accounts`, session, { id: uuidv7(), adult: true, termsVersion: terms.version });
  await call("PATCH", `${BACKEND}/v1/accounts/me`, session, { name, surnames });
  return { email, surnames, session };
}

export const newMother = () => newAccount("Madre");

/** «Ya estoy en este grupo», said to Brezo by anybody with an account. */
export async function askToBeLinked({ session }: Account, who: { name: string; surnames: string; birthDate: string }) {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/link-requests`, session, { id, groupId: BREZO.id, ...who });
  return id;
}

/** She opens the link of an invitation. It fails with what the backend answers. */
export const acceptInvitation = async ({ session }: Account, invitationId: string) =>
  call("POST", `${BACKEND}/v1/invitations/accept`, session, { invitationId });

/** She asks for a place in Brezo for a child: in the troop, unless another birth date says otherwise. */
export async function apply({ surnames, session }: Account, name: string, birthDate = "2014-04-04"): Promise<string> {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/enrollments`, session, {
    id,
    groupId: BREZO.id,
    forWhom: "child",
    member: { name, surnames, birthDate },
    guardians: [{ name: "Madre", surnames, relationship: "mother", isMe: true }],
    emergencyContact: { name: `Abuela ${surnames}`, phone: "+34 600 000 000" },
  });
  await call("POST", `${BACKEND}/v1/family/enrollments/${id}/submit`, session);
  return id;
}

/** A mother with her children already admitted in Brezo. Troop, all of them: its coordination is Irene. */
export const newFamily = (...names: string[]) => newFamilyOf(...names.map((name) => ({ name })));

/** The same, with the birth dates: they say which section each one goes to. */
export async function newFamilyOf(...members: { name: string; birthDate?: string }[]): Promise<Family> {
  const applicant = await newMother();
  const { email, surnames, session: mother } = applicant;
  const children: Child[] = [];
  for (const { name, birthDate } of members) {
    const id = await apply(applicant, name, birthDate);
    const admitted = await call<{ memberId: string }>("POST", `${BACKEND}/v1/kraal/enrollments/${id}/admit`, await staff(BREZO.coordinator), { confirmOverCapacity: true });
    children.push({ id: admitted.memberId, name });
  }
  await call("PUT", `${BACKEND}/v1/session/context`, mother, { groupId: BREZO.id });
  return { email, surnames, children, session: mother, ask: (path) => call("GET", `${BACKEND}${path}`, mother) };
}

const CHILD_BIRTH_DATE = "2014-04-04";
const EVERY_RIGHT = ["view", "documents", "sign", "pay", "notices", "pickup"];

/** The group registers a girl with her guardians, or an adult who can have her own record. */
async function register(group: GroupName, member: { name: string; surnames: string; adult?: boolean }, guardians: { id?: string; name: string; surnames: string; rights?: string[] }[]) {
  const { coordinator, troop, rovers } = GROUPS[group];
  const people = guardians.map((g) => ({ id: uuidv7(), relationship: "mother", rights: EVERY_RIGHT, ...g }));
  const id = uuidv7();
  const birthDate = member.adult ? "2007-03-08" : CHILD_BIRTH_DATE;
  await call("POST", `${BACKEND}/v1/kraal/members`, await staff(coordinator, GROUPS[group]), {
    id, name: member.name, surnames: member.surnames, birthDate, sectionId: member.adult ? rovers : troop, guardians: people,
  });
  return { member: id, guardians: people.map((p) => p.id) };
}

async function invite(group: GroupName, personId: string, email: string) {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/kraal/invitations`, await staff(GROUPS[group].coordinator, GROUPS[group]), { invitations: [{ id, personId, email }] });
  return id;
}

/** A girl the group has registered with her mother, whom nobody has invited yet. */
export async function uninvitedMother(group: GroupName, child: string) {
  const surnames = `Prueba ${randomUUID().slice(0, 8)}`;
  const { member } = await register(group, { name: child, surnames }, [{ name: "Madre", surnames }]);
  return { member, child, surnames, birthDate: CHILD_BIRTH_DATE };
}

export interface Invited {
  email: string;
  surnames: string;
  child: string;
  /** The id in the invitation's link. */
  invitation: string;
}

/** Somebody signed up whom a group invites as the mother of a girl it has registered; `family`, somebody who is already in one. */
export async function invitedMother(group: GroupName, child: string, family?: Family): Promise<Invited> {
  const { email, surnames } = family ?? (await newAccount("Madre"));
  const { guardians } = await register(group, { name: child, surnames }, [{ name: "Madre", surnames }]);
  return { email, surnames, child, invitation: await invite(group, guardians[0]!, email) };
}

/**
 * Siblings a group has registered, with a mother and a father already inside; he, with the rights he is given. For the
 * group that only takes in whoever has its link, and for what two guardians do between them.
 */
export async function newParents(group: GroupName, names: string[], hisRights: string[] = EVERY_RIGHT): Promise<[mother: Family, father: Family]> {
  const accounts = [await newAccount("Madre"), await newAccount("Padre")] as const;
  const people = [
    { id: uuidv7(), name: "Madre", surnames: accounts[0].surnames },
    { id: uuidv7(), name: "Padre", surnames: accounts[1].surnames, relationship: "father", rights: hisRights },
  ] as const;
  const children: Child[] = [];
  for (const name of names) children.push({ id: (await register(group, { name, surnames: accounts[0].surnames }, [...people])).member, name });
  const inside = async ({ email, surnames, session }: Account, person: string): Promise<Family> => {
    await call("POST", `${BACKEND}/v1/invitations/accept`, session, { invitationId: await invite(group, person, email) });
    await call("PUT", `${BACKEND}/v1/session/context`, session, { groupId: GROUPS[group].id });
    return { email, surnames, session, children, ask: (path) => call("GET", `${BACKEND}${path}`, session) };
  };
  return [await inside(accounts[0], people[0].id), await inside(accounts[1], people[1].id)];
}

interface Settings {
  visibility: string;
  enrollmentOpen: boolean;
  askSchool: boolean;
  sections: { section: { id: string }; capacity?: number }[];
}
/** How a group is now, and a way to leave it like that: for the tests that change what everybody shares. */
export async function rememberSettings(group: GroupName) {
  const [coordination, url] = [() => staff(GROUPS[group].coordinator, GROUPS[group]), `${BACKEND}/v1/kraal/settings`];
  const { visibility, enrollmentOpen, askSchool, sections } = await call<Settings>("GET", url, await coordination());
  const capacities = sections.map(({ section, capacity }) => ({ sectionId: section.id, capacity }));
  return async () => call("PUT", url, await coordination(), { visibility, enrollmentOpen, askSchool, capacities });
}

/** The link a group gives, as the kraal shows it and its QR carries it. */
export const linkOf = async (group: GroupName) =>
  (await call<{ link: { url: string } }>("GET", `${BACKEND}/v1/kraal/settings`, await staff(GROUPS[group].coordinator, GROUPS[group]))).link.url;

/** An adult member whom Brezo invites to manage her own record, with a mother it registered who can do everything. */
export async function invitedHolder(name: string) {
  const { email, surnames, session } = await newAccount(name);
  const { member } = await register("Brezo 214", { name, surnames, adult: true }, [{ name: "Madre", surnames }]);
  const record = () => call<{ authorizations: { rights: string[]; confirmedAt?: string }[] }>("GET", `${BACKEND}/v1/family/me/record`, session);
  const open = () => call("PUT", `${BACKEND}/v1/session/context`, session, { groupId: BREZO.id });
  return { email, surnames, invitation: await invite("Brezo 214", member, email), authorizations: async () => (await open(), (await record()).authorizations) };
}

export interface Overview {
  documents: { type: { id: string; name: string; documentClass: string; answerKind?: string }; status: string; requested: boolean; openRequest?: { id: string }; signature?: { id: string; answer: string } }[];
}
export const overview = (family: Family, child: Child) => family.ask<Overview>(`/v1/family/children/${child.id}/documents`);

/** The troop's coordination decides on what the family sent. */
export const rejectRequest = async (id: string, familyMessage: string) => call("POST", `${BACKEND}/v1/kraal/change-requests/${id}/reject`, await staff(IRENE), { familyMessage });
export const approveRequest = async (id: string) => call("POST", `${BACKEND}/v1/kraal/change-requests/${id}/approve`, await staff(IRENE));

/** The group's coordination changes what a guardian can do. */
export async function changeRights(child: Child, rights: string[]) {
  const marta = await staff(BREZO.coordinator);
  const record = await call<{ guardians: { personId: string }[] }>("GET", `${BACKEND}/v1/kraal/members/${child.id}`, marta);
  await call("PUT", `${BACKEND}/v1/kraal/members/${child.id}/guardians/${record.guardians[0]!.personId}/rights`, marta, { rights, reason: "Made-up custody ruling" });
}

export function uuidv7() {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(13, 16)}-${random.slice(16, 20)}-${random.slice(20)}`;
}

/** The group asks the troop's families to review their data. Whoever opens one closes it: the seed's families see it too. */
export async function openPeriod(message: string) {
  const id = uuidv7();
  const deadline = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await call("POST", `${BACKEND}/v1/kraal/update-periods`, await staff(BREZO.coordinator), { id, sectionIds: [BREZO.troop], deadline, message });
  return { id, close: () => closePeriod(id) };
}
/** Closing one that is already closed does nothing. */
export const closePeriod = async (id: string) => call("POST", `${BACKEND}/v1/kraal/update-periods/${id}/close`, await staff(BREZO.coordinator));

/** Somebody's health. Opening it is what leaves the trace the family sees. */
const health = (id: string, action = "") => `${BACKEND}/v1/kraal/health-change-requests/${id}${action}`;
export const openHealth = async (id: string) => call("GET", health(id), await staff(IRENE));
export const approveHealth = async (id: string) => call("POST", health(id, "/approve"), await staff(IRENE));
export const adjustHealth = async (id: string, content: unknown, familyMessage: string) => call("POST", health(id, "/adjust"), await staff(IRENE), { content, familyMessage });
export const rejectHealth = async (id: string, familyMessage: string) => call("POST", health(id, "/reject"), await staff(IRENE), { familyMessage });

/** The group's coordination answers what somebody asked to change, field by field. */
export interface FieldAnswer {
  field: string;
  decision: "approve" | "reject";
  reason?: string;
}
export const resolveDataChange = async (id: string, decisions: FieldAnswer[]) =>
  call("POST", `${BACKEND}/v1/kraal/data-change-requests/${id}/resolve`, await staff(BREZO.coordinator), { decisions });

/** A scouter of the section writes to its families; it goes out at once. */
const RAUL = "raul.prieto@example.com";
export async function sendNotice(text: string) {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/kraal/notices`, await staff(RAUL), { id, sectionId: BREZO.troop, text });
  return id;
}

interface Announced {
  version: number;
}
const announcements = (id = "", action = "") => `${BACKEND}/v1/kraal/announcements${id && `/${id}`}${action}`;

/** The group's coordination puts an announcement for the troop on the board, asking to confirm it was read. Whoever puts one takes it down. */
export async function pinAnnouncement(title: string, text: string) {
  const id = uuidv7();
  const marta = () => staff(BREZO.coordinator);
  const day = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
  const content = { title, allSections: false, sectionIds: [BREZO.troop], date: day, requestConfirmation: true };
  let now = await call<Announced>("POST", announcements(), await marta(), { ...content, id, text });
  now = await call<Announced>("POST", announcements(id, "/publish"), await marta(), { version: now.version });
  return {
    id,
    change: async (newText: string) => {
      now = await call<Announced>("PUT", announcements(id), await marta(), { ...content, text: newText, version: now.version });
    },
    takeDown: async () => call("POST", announcements(id, "/withdraw"), await marta()),
  };
}

const activities = (id = "", action = "") => `${BACKEND}/v1/kraal/activities${id && `/${id}`}${action}`;
export const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** What the group's coordination does with an outing of the troop. Whoever publishes one cancels it. */
export async function publishOuting(title: string, signUp: { places?: number; priceCents?: number; instalments?: { dueDate: string; amountCents: number }[] } = {}) {
  const id = uuidv7();
  const marta = () => staff(BREZO.coordinator);
  const content = {
    type: "outing", title, allSections: false, sectionIds: [BREZO.troop], dates: { startDate: inDays(30), startTime: "09:00", endDate: inDays(30), endTime: "18:00" }, place: "Molinos de Peña Alta",
    signUp: { until: inDays(20), waitlist: "coordination", ...signUp },
  };
  let now = await call<{ version: number }>("POST", activities(), await marta(), { ...content, id });
  now = await call("POST", activities(id, "/publish"), await marta(), { version: now.version });
  return {
    id,
    movedTo: async (place: string) => {
      now = await call("PUT", activities(id), await marta(), { ...content, place, version: now.version });
    },
    signUpOnTheSpot: async (memberId: string) => call("POST", activities(id, "/signups"), await staff(RAUL), { id: uuidv7(), memberId }),
    offerPlaceTo: async (signupId: string) => call("POST", activities(id, `/signups/${signupId}/offer`), await marta()),
    cancel: async () => call("POST", activities(id, "/cancel"), await marta()),
  };
}

const ELENA = "elena.soto@example.com";
const payments = (id: string, rest = "") => `${BACKEND}/v1/kraal/payments/${id}${rest}`;
/** A payment asked of one member, and what the treasury answers to its proofs. Cancelling it is only for what is not paid. */
export async function askForPayment(memberId: string, title: string, amountCents: number) {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/kraal/payments`, await staff(ELENA), { id, memberId, title, amountCents, dueDate: inDays(20) });
  const proof = async () => (await call<{ proofs: { id: string; status: string }[] }>("GET", payments(id), await staff(ELENA))).proofs.find((p) => p.status === "sent")!.id;
  return {
    id,
    askForAnotherProof: async (familyMessage: string) => call("POST", payments(id, "/reject"), await staff(ELENA), { proofId: await proof(), familyMessage }),
    verify: async () => call("POST", payments(id, "/verify"), await staff(ELENA), { proofId: await proof() }),
  };
}

/** A thing with two sizes and another with none, that the families can order. Whoever opens it closes it. */
export async function letFamiliesOrder(title: string) {
  const id = uuidv7();
  const forms = (rest = "") => `${BACKEND}/v1/kraal/order-forms${rest}`;
  const items = [{ id: uuidv7(), name: "Polar", priceCents: 2500, sizes: ["S", "M"] }, { id: uuidv7(), name: "Pañoleta", priceCents: 600, sizes: [] }];
  await call("POST", forms(), await staff(ELENA), { id, title, allSections: true, sectionIds: [], orderBy: inDays(10), payBy: inDays(20), items });
  return { id, close: async () => call("POST", forms(`/${id}/close`), await staff(ELENA), { cancel: "all" }) };
}

/** The group's coordination stops asking for a document, by its name. What a test creates is not left asking the seed's families. */
export async function archiveType(name: string) {
  const marta = await staff(BREZO.coordinator);
  const { types } = await call<{ types: { id: string; name: string }[] }>("GET", `${BACKEND}/v1/kraal/document-types`, marta);
  for (const { id } of types.filter((type) => type.name === name)) {
    await call("PATCH", `${BACKEND}/v1/kraal/document-types/${id}`, marta, { archived: true });
  }
}

/** What the group answers to what a family asked for about the data of a member. */
export const answerRightsRequest = async (id: string, answer: { lastDay: string } | { reason: string }) =>
  call("POST", `${BACKEND}/v1/kraal/rights-requests/${id}/${"reason" in answer ? "reject" : "accept"}`, await staff(BREZO.coordinator), answer);

/** The mother asks for one of her children to leave the group, with or without having the data deleted. */
export async function askToLeave({ session }: Family, { id: memberId }: Child, kind: "withdrawal" | "erasure") {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/rights-requests`, session, { id, memberId, kind });
  return id;
}

/** What she has asked about her data, as her app sees it: the newest first. */
export const rightsRequestsOf = ({ ask }: Family) =>
  ask<{ requests: { id: string; status: string; reason?: string; lastDay?: string }[] }>("/v1/family/rights-requests");
