import type { Schemas } from "../api/client";
import { FakeProblem, isReached, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE, FAKE_SECTIONS } from "./people";

/** Somebody of the invented roster: what their record says, and how many of their documents are missing. */
export type FakeMember = Schemas["MemberRecord"] & { pendingDocuments: number };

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

const guardian = (n: number, { rights = EVERY_RIGHT, appState = "active", ...person }: GuardianSample): Schemas["RecordGuardian"] => ({
  personId: `0193f1a0-0000-7000-8000-0000000e0${String(n).padStart(3, "0")}`,
  ...person,
  contactOrder: (n % 10) + 1,
  rights,
  holderDecides: false,
  appState,
});

type Sample = Pick<FakeMember, "name" | "surnames" | "birthDate" | "section"> & { guardians: GuardianSample[] } & Partial<
    Pick<FakeMember, "address" | "phone" | "school" | "adult" | "holder" | "pendingDocuments" | "inGroupSince">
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
    pendingDocuments: 1,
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
    pendingDocuments: 2,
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

export const fakeMembers = (): FakeMember[] =>
  structuredClone(SAMPLES).map(({ guardians, adult = false, pendingDocuments = 0, ...sample }, at) => ({
    id: id(60 + at),
    adult,
    pendingDocuments,
    ...sample,
    guardians: guardians.map((one, order) => guardian(at * 10 + order, one)),
    invitations: [],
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
    members: membersOf(request).map(({ id, name, surnames, section, adult, holder, guardians, pendingDocuments }) => ({
      id, name, surnames, section, adult, holder, pendingDocuments,
      guardians: guardians.map(({ personId, name, surnames, appState }) => ({ personId, name, surnames, appState })),
    })),
  });
};

const record: Operation = (request) => {
  const found = membersOf(request).find(({ id }) => id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  const { pendingDocuments: _, ...member } = found;
  const pending = request.world.dataChanges.find(({ memberId, status }) => memberId === member.id && status === "submitted");
  return ok<Schemas["MemberRecord"]>({ ...member, pendingDataChangeId: pending?.id });
};

export const memberOperations: Operations = {
  "GET /v1/kraal/members": list,
  "GET /v1/kraal/members/{id}": record,
};
