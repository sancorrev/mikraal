import type { Schemas } from "../api/client";
import { rosterDocuments } from "./member-documents";
import { FakeProblem, isReached, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE, FAKE_SECTIONS } from "./people";

/** Somebody of the invented roster: what their whole record says. */
export type FakeMember = Schemas["MemberRecord"] & Required<Pick<Schemas["MemberRecord"], "invitations" | "rightsHistory">>;

/** The same people as in the documents: their ids go from 60. */
const id = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${n}`;
const EVERY_RIGHT: Schemas["Right"][] = ["view", "documents", "sign", "pay", "notices", "pickup"];

interface GuardianSample {
  name: string;
  surnames: string;
  relationship?: string;
  appState?: Schemas["AppState"];
  rights?: Schemas["Right"][];
}

const guardianId = (n: number) => `0193f1a0-0000-7000-8000-0000000e0${String(n).padStart(3, "0")}`;

const guardian = (n: number, { rights = EVERY_RIGHT, appState = "active", ...person }: GuardianSample): Schemas["RecordGuardian"] => ({
  personId: guardianId(n),
  ...person,
  contactOrder: (n % 10) + 1,
  rights,
  holderDecides: false,
  appState,
});

type Sample = Pick<FakeMember, "name" | "surnames" | "birthDate" | "section"> & { guardians: GuardianSample[] } & Partial<
    Pick<FakeMember, "address" | "phone" | "school" | "adult" | "holder" | "inGroupSince">
  >;

const SAMPLES: readonly Sample[] = [
  {
    name: "Lucía",
    surnames: "Herrero",
    birthDate: "2014-02-11",
    section: FAKE_SECTIONS.troop,
    inGroupSince: "2022–23",
    // The secretary corrected the floor after the family opened the form.
    address: { line: "Calle del Olmo 14, 3.º B", postalCode: "28012", municipality: "Madrid" },
    phone: "600 111 222",
    school: "CEIP La Encina",
    guardians: [
      { name: "Ana", surnames: "Campos", relationship: "mother" },
      { name: "Javier", surnames: "Herrero", relationship: "father", appState: "invitation-sent", rights: ["view", "notices", "pickup"] },
    ],
  },
  {
    name: "Iker",
    surnames: "Prieto",
    birthDate: "2013-06-30",
    section: FAKE_SECTIONS.troop,
    inGroupSince: "2024–25",
    address: { line: "Avenida del Puerto 3", postalCode: "28011", municipality: "Madrid" },
    guardians: [{ name: "Beatriz", surnames: "Ramos", relationship: "mother" }],
  },
  {
    name: "Leo",
    surnames: "Castillo",
    birthDate: "2016-09-02",
    section: FAKE_SECTIONS.cubs,
    inGroupSince: "2025–26",
    school: "Colegio San Isidro",
    guardians: [{ name: "Paula", surnames: "Mena", relationship: "mother" }],
  },
  {
    name: "Vega",
    surnames: "Montes Rey",
    birthDate: "2019-04-18",
    section: FAKE_SECTIONS.beavers,
    inGroupSince: "2026–27",
    guardians: [{ name: "Rosa", surnames: "Rey", relationship: "mother", appState: "not-invited" }],
  },
  {
    name: "Noa",
    surnames: "Ferrer Sanz",
    birthDate: "2017-12-01",
    section: FAKE_SECTIONS.cubs,
    inGroupSince: "2025–26",
    guardians: [
      { name: "Clara", surnames: "Sanz", relationship: "mother" },
      { name: "Marc", surnames: "Ferrer", relationship: "father" },
    ],
  },
  {
    name: "Sofía",
    surnames: "Navarro Gil",
    birthDate: "2008-03-08",
    section: FAKE_SECTIONS.rovers,
    inGroupSince: "2019–20",
    adult: true,
    holder: { appState: "active", confirmed: true },
    phone: "600 333 444",
    guardians: [{ name: "Teresa", surnames: "Gil", relationship: "mother", rights: ["view", "notices"] }],
  },
];

/** Javier has one that nobody has answered; Rosa had one and it ran out. */
const INVITATIONS: readonly Schemas["KraalInvitation"][] = [
  { id: "0193f1a0-0000-7000-8000-0000000f3001", personId: guardianId(1), email: "javier.herrero@example.com", status: "submitted", createdAt: "2026-12-20T17:05:00Z", expiresIn: "2099-01-03T17:05:00Z" },
  { id: "0193f1a0-0000-7000-8000-0000000f3002", personId: guardianId(30), email: "rosa.rey@example.com", status: "expired", createdAt: "2026-10-01T17:05:00Z", expiresIn: "2026-10-15T17:05:00Z" },
];

export const fakeMembers = (): FakeMember[] =>
  structuredClone(SAMPLES).map(({ guardians, adult = false, ...sample }, at) => ({
    id: id(60 + at),
    adult,
    ...sample,
    guardians: guardians.map((one, order) => guardian(at * 10 + order, one)),
    invitations: structuredClone(INVITATIONS.filter(({ personId }) => guardians.some((_, order) => guardianId(at * 10 + order) === personId))),
    rightsHistory: [],
    version: 1,
  }));

/** How the contract names somebody next to a request. */
export const memberName = ({ id, name, surnames, section }: FakeMember): Schemas["HealthMember"] => ({ id, name, surnames, section });

export const memberOf = (members: readonly FakeMember[], memberId: string): FakeMember => {
  const found = members.find((one) => one.id === memberId);
  if (!found) throw new Error("The invented data mention somebody who is not in the invented roster");
  return found;
};

/** The members this position sees. */
export const membersOf = ({ persona, world }: FakeRequest) =>
  world.members.filter(({ section }) => isReached(FAKE_PEOPLE[persona].reach.roster, section));

const list: Operation = (request) => {
  if (!FAKE_PEOPLE[request.persona].reach.roster) throw new FakeProblem(403, "forbidden");
  return ok<Schemas["Roster"]>({
    members: membersOf(request).map(({ id, name, surnames, section, adult, holder, guardians }) => ({
      id, name, surnames, section, adult, holder,
      ...rosterDocuments(request.world, { id, section }),
      guardians: guardians.map(({ personId, name, surnames, appState }) => ({ personId, name, surnames, appState })),
    })),
  });
};

const record: Operation = (request) => {
  const found = membersOf(request).find(({ id }) => id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  const pending = request.world.dataChanges.find(({ memberId, status }) => memberId === found.id && status === "submitted");
  const { reach } = FAKE_PEOPLE[request.persona];
  return ok<Schemas["MemberRecord"]>({
    ...found,
    invitations: reach.families && found.invitations,
    rightsHistory: reach.rights && found.rightsHistory,
    pendingDataChangeId: pending?.id,
  });
};

export const memberOperations: Operations = {
  "GET /v1/kraal/members": list,
  "GET /v1/kraal/members/{id}": record,
};
