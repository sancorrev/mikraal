import type { Schemas } from "../api/client";
import { addDays } from "../activities/days";
import { today } from "./clock";
import type { FakeMember } from "./members";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_GROUP, FAKE_PEOPLE, FAKE_SECTIONS } from "./people";
import type { World } from "./world";

type Round = Schemas["KraalRound"];
type Preview = Schemas["RenewalPreview"];
type Section = Schemas["SectionSummary"];
type Tracked = Schemas["TrackedMember"];

/** What the coordination and the families have said; who renews and to where is worked out each time. */
export interface FakeRound extends Omit<Round, "preview"> {
  stays: string[];
  answers: Record<string, Omit<Tracked, "id" | "name" | "surnames" | "from">>;
}

export const NEXT_ROUND = "0193f1a0-0000-7000-8000-000000002728";
/** From this day the renewal of the next round is open; before, it is only prepared. */
const OPENS = "2027-06-10";

const { beavers, cubs, troop, rovers } = FAKE_SECTIONS;
/** With few places in the troop: that way it goes over them. */
const AGES = [
  { section: beavers, from: 6, to: 7, places: 18 },
  { section: cubs, from: 8, to: 11, places: 24 },
  { section: troop, from: 12, to: 14, places: 5 },
  { section: rovers, from: 17, to: 21, places: undefined },
] as const;
const order = (section: Section | undefined) => AGES.findIndex((one) => one.section.id === section?.id);

interface Somebody {
  id: string;
  name: string;
  surnames: string;
  born: number;
  section?: Section;
  family: string;
  accounts: number;
}

/** They fill the sections: only the ones of the roster have a record. */
const OTHERS: readonly Somebody[] = (
  [
    ["Vera", "Molina Soto", 2019, beavers],
    ["Hugo", "Navarro Gil", 2015, cubs],
    ["Mario", "Herrero Campos", 2015, cubs],
    ["Irene", "Ortega Pardo", 2015, cubs],
    ["Leo", "Santos Prieto", 2015, cubs],
    ["Nora", "Herrero Campos", 2017, cubs],
    ["Bruno", "Lara Peña", 2014, troop],
    ["Aitor", "Ruiz Vega", 2010, troop],
    ["Unai", "Soto Mena", 2013, troop],
    ["Daniel", "Roca Sanz", 2005, rovers],
  ] as const
).map(([name, surnames, born, section], n) => ({ id: `0193f1a0-0000-7000-8000-0000ad0000${String(n).padStart(2, "0")}`, name, surnames, born, section, family: surnames, accounts: 2 }));

const fromRoster = ({ id, name, surnames, birthDate, section, guardians, holder }: FakeMember): Somebody => ({
  id,
  name,
  surnames,
  born: Number(birthDate.slice(0, 4)),
  section,
  family: surnames,
  accounts: guardians.filter(({ appState, rights }) => appState === "active" && rights.includes("notices")).length + (holder ? 1 : 0),
});
const everybody = ({ members }: World) => [...members.map(fromRoster), ...OTHERS].sort((a, b) => `${a.name} ${a.surnames}`.localeCompare(`${b.name} ${b.surnames}`, "es"));
const idOf = (name: string) => OTHERS.find((one) => one.name === name)!.id;
const inRoster = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${n}`;

const placesOfToday = (): Round["capacities"] => AGES.map(({ section, places }) => ({ section, capacity: places }));

export function fakeRounds(): FakeRound[] {
  const isOpen = today() >= OPENS;
  const at = (days: number) => `${addDays(today(), days)}T17:00:00Z`;
  return [
    {
      id: NEXT_ROUND,
      version: 1,
      name: "2027–28",
      validFrom: "2027-09-01",
      validTo: "2028-08-31",
      status: "planned",
      renewalDeadline: isOpen ? addDays(today(), 15) : "2027-07-15",
      ...(isOpen ? { renewalOpenedAt: at(-14), renewalOpenedBy: { name: "Marta", surnames: "Ibáñez" } } : {}),
      capacities: placesOfToday(),
      stays: [idOf("Hugo")],
      answers: isOpen
        ? {
            [inRoster(60)]: { status: "completed", updatedAt: at(-11), completedAt: at(-11) },
            [inRoster(63)]: { status: "not_continuing", updatedAt: at(-2), decidedAt: at(-2) },
            [inRoster(64)]: { status: "in_progress", updatedAt: at(-2) },
            [inRoster(61)]: { status: "pending", lastRemindedAt: at(-9) },
            [idOf("Irene")]: { status: "not_continuing", updatedAt: at(-6), decidedAt: at(-6) },
            [idOf("Nora")]: { status: "completed", updatedAt: at(-10), completedAt: at(-10) },
            [idOf("Mario")]: { status: "completed", updatedAt: at(-10), completedAt: at(-10) },
            [idOf("Unai")]: { status: "completed", updatedAt: at(-7), completedAt: at(-7) },
          }
        : {},
    },
    { ...FAKE_GROUP.round, version: 1, validFrom: "2026-09-01", validTo: "2027-08-31", status: "open", capacities: placesOfToday(), stays: [], answers: {} },
  ];
}

// ---- Who renews, and where

/** As the server: by the year, never back to a younger section, and nobody older than the oldest one. */
function placed(round: FakeRound, one: Somebody): Schemas["PreviewMember"] {
  const roundAge = Number(round.validFrom.slice(0, 4)) - one.born;
  const stays = round.stays.includes(one.id);
  const said = { id: one.id, name: one.name, surnames: one.surnames, roundAge, from: one.section, stays };
  if (roundAge > AGES.at(-1)!.to) return { ...said, outcome: "over-age" };
  if (stays && one.section) return { ...said, to: one.section, outcome: "renews" };
  const byAge = AGES.find(({ from, to }) => from <= roundAge && roundAge <= to)?.section;
  if (!byAge) return { ...said, outcome: "no-section" };
  return { ...said, to: order(byAge) < order(one.section) ? one.section : byAge, outcome: "renews" };
}

function previewOf(world: World, round: FakeRound): Preview {
  const all = everybody(world);
  const members = all.map((one) => placed(round, one));
  const renewing = members.filter(({ outcome }) => outcome === "renews");
  const sections = round.capacities.map(({ section, capacity }) => {
    const there = renewing.filter(({ to }) => to?.id === section.id);
    return { section, capacity, expected: there.length, staying: there.filter(({ from }) => from?.id === section.id).length, overCapacity: capacity !== undefined && there.length > capacity };
  });
  return {
    sections,
    members,
    renewingMembers: renewing.length,
    families: new Set(renewing.map(({ id }) => all.find((one) => one.id === id)!.family)).size,
    toResolve: members.length - renewing.length,
    overCapacity: sections.some((one) => one.overCapacity),
  };
}

const viewOf = ({ stays: _, answers: __, ...round }: FakeRound): Round => round;
const whole = (world: World, round: FakeRound): Round => ({ ...viewOf(round), ...(round.status === "planned" ? { preview: previewOf(world, round) } : {}) });

// ---- Planning

function onlyWhoPlans({ persona }: FakeRequest) {
  if (!FAKE_PEOPLE[persona].reach.rounds) throw new FakeProblem(403, "forbidden");
}
function roundOf(request: FakeRequest): FakeRound {
  const found = request.world.rounds.find(({ id }) => id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}
/** In `overtaken`, a colleague has just opened the renewal. */
function prepared(request: FakeRequest): FakeRound {
  onlyWhoPlans(request);
  const round = roundOf(request);
  if (request.scenario === "overtaken" && round.status === "planned") round.renewalOpenedAt ??= now();
  if (round.status !== "planned") throw new FakeProblem(409, "round-not-planned");
  if (round.renewalOpenedAt) throw new FakeProblem(409, "renewal-already-open", { roundId: round.id });
  return round;
}

const list: Operation = (request) => {
  onlyWhoPlans(request);
  return ok<Schemas["KraalRounds"]>({ rounds: request.world.rounds.map(viewOf).sort((a, b) => b.validFrom.localeCompare(a.validFrom)) });
};
const one: Operation = (request) => {
  onlyWhoPlans(request);
  return ok(whole(request.world, roundOf(request)));
};

function check(world: World, id: string, { name, validFrom, validTo, renewalDeadline }: Omit<Schemas["RoundChange"], "version">) {
  const wrong = [
    ...(name.trim() ? [] : ["name"]),
    ...(validTo > validFrom ? [] : ["validTo"]),
    ...(renewalDeadline >= today() && renewalDeadline <= validTo ? [] : ["renewalDeadline"]),
  ];
  if (wrong.length > 0) throw new FakeProblem(400, "invalid-request", { fields: wrong });
  const others = world.rounds.filter((round) => round.id !== id && round.status !== "cancelled");
  if (!others.some(({ status }) => status === "open")) throw new FakeProblem(409, "no-open-round");
  if (others.some((round) => validFrom <= round.validTo && round.validFrom <= validTo)) throw new FakeProblem(409, "round-overlaps");
}
const withPlaces = (before: Round["capacities"], sections: Schemas["SectionCapacity"][] = []): Round["capacities"] =>
  before.map(({ section, capacity }) => {
    const said = sections.find(({ sectionId }) => sectionId === section.id);
    return { section, capacity: said ? (said.capacity ?? undefined) : capacity };
  });

const create: Operation = (request) => {
  onlyWhoPlans(request);
  const { world } = request;
  const { id, sections, ...dates } = request.body as Schemas["NewRound"];
  const known = world.rounds.find((round) => round.id === id);
  if (known) return ok(whole(world, known));
  check(world, id, dates);
  const made: FakeRound = { id, version: 1, ...dates, status: "planned", capacities: withPlaces(placesOfToday(), sections), stays: [], answers: {} };
  world.rounds.push(made);
  return ok(whole(world, made));
};
/** In `overtaken`, a colleague has just given more time and more places to the troop. Once. */
function changedByAnother({ scenario, world }: FakeRequest, round: FakeRound) {
  if (scenario !== "overtaken" || world.wasOvertaken || round.status !== "planned") return;
  world.wasOvertaken = true;
  const capacities = round.capacities.map((each) => (each.section.name === "Tropa" ? { ...each, capacity: 9 } : each));
  Object.assign(round, { renewalDeadline: "2027-07-31", capacities, version: round.version + 1 });
}
const change: Operation = (request) => {
  onlyWhoPlans(request);
  changedByAnother(request, roundOf(request));
  const round = prepared({ ...request, scenario: "normal" });
  const { sections, version, ...dates } = request.body as Schemas["RoundChange"];
  check(request.world, round.id, dates);
  const capacities = withPlaces(round.capacities, sections);
  const isSaved = JSON.stringify({ ...viewOf(round), ...dates, capacities }) === JSON.stringify(viewOf(round));
  if (version !== round.version && !isSaved) throw new FakeProblem(409, "round-changed", { version: round.version });
  if (!isSaved) Object.assign(round, dates, { capacities, version: round.version + 1 });
  return ok(whole(request.world, round));
};
const cancel: Operation = (request) => {
  const round = prepared(request);
  Object.assign(round, { status: "cancelled", version: round.version + 1 });
  return ok(whole(request.world, round));
};
const stay: Operation = (request) => {
  onlyWhoPlans(request);
  const round = roundOf(request);
  const { stays } = request.body as Schemas["RoundStay"];
  const memberId = request.subId ?? "";
  if (!everybody(request.world).some(({ id }) => id === memberId)) throw new FakeProblem(404, "not-found");
  if (round.status !== "planned") throw new FakeProblem(409, "round-not-planned");
  round.stays = [...round.stays.filter((id) => id !== memberId), ...(stays ? [memberId] : [])];
  return ok(whole(request.world, round));
};
const open: Operation = (request) => {
  const round = prepared(request);
  const preview = previewOf(request.world, round);
  const { version, acceptOverCapacity } = request.body as Schemas["RenewalOpening"];
  if (version !== undefined && version !== round.version) throw new FakeProblem(409, "round-changed", { version: round.version });
  if (!round.renewalDeadline || round.renewalDeadline < today()) throw new FakeProblem(409, "renewal-deadline-passed");
  if (preview.overCapacity && !acceptOverCapacity) {
    throw new FakeProblem(409, "renewal-over-capacity", { sectionIds: preview.sections.filter((section) => section.overCapacity).map(({ section }) => section.id) });
  }
  const { name, surnames } = FAKE_PEOPLE[request.persona];
  Object.assign(round, { renewalOpenedAt: now(), renewalOpenedBy: { name, surnames }, version: round.version + 1 });
  return ok(whole(request.world, round));
};

// ---- Following it

function renewing(request: FakeRequest): FakeRound & Required<Pick<Round, "renewalDeadline" | "renewalOpenedAt">> {
  const round = roundOf(request);
  if (!round.renewalOpenedAt || !round.renewalDeadline) throw new FakeProblem(409, "renewal-not-open");
  return { ...round, renewalOpenedAt: round.renewalOpenedAt, renewalDeadline: round.renewalDeadline };
}
const trackedOf = (world: World, round: FakeRound) => {
  const all = everybody(world);
  return previewOf(world, round).members.flatMap(({ id, name, surnames, from, to }) =>
    to ? [{ to, accounts: all.find((each) => each.id === id)!.accounts, member: { id, name, surnames, from, ...(round.answers[id] ?? { status: "pending" }) } as Tracked }] : [],
  );
};
type Followed = ReturnType<typeof trackedOf>[number];
const isUnfinished = ({ member }: Followed) => member.status === "pending" || member.status === "in_progress";
const wasRemindedToday = ({ member }: Followed) => member.lastRemindedAt?.slice(0, 10) === now().slice(0, 10);
const accountsOf = (all: readonly Followed[]) => all.reduce((sum, { accounts }) => sum + accounts, 0);
const countsOf = (all: readonly Followed[]): Schemas["RenewalCounts"] => {
  const count = (status: Tracked["status"]) => all.filter(({ member }) => member.status === status).length;
  return { renewed: count("completed"), inProgress: count("in_progress"), notStarted: count("pending"), notContinuing: count("not_continuing"), withdrawn: count("withdrawn") };
};

const tracking: Operation = (request) => {
  const { world, persona } = request;
  const { rounds: isPlanner, families } = FAKE_PEOPLE[persona].reach;
  if (!isPlanner && !families) throw new FakeProblem(403, "forbidden");
  const round = renewing(request);
  const all = trackedOf(world, round);
  const status = request.query.get("status");
  const isSeen = ({ member }: Followed) => (isPlanner || member.status === "not_continuing" || member.status === "withdrawn") && (!status || member.status === status);
  return ok<Schemas["RenewalTracking"]>({
    roundId: round.id,
    roundName: round.name,
    renewalDeadline: round.renewalDeadline,
    renewalOpenedAt: round.renewalOpenedAt,
    fullView: isPlanner ?? false,
    totals: countsOf(all),
    ...(isPlanner ? { remindableAccounts: round.renewalDeadline < today() ? 0 : accountsOf(all.filter((each) => isUnfinished(each) && !wasRemindedToday(each))) } : {}),
    sections: AGES.flatMap(({ section }) => {
      const there = all.filter(({ to }) => to.id === section.id);
      return there.length > 0 ? [{ section, counts: countsOf(there), members: there.filter(isSeen).map(({ member }) => member) }] : [];
    }),
  });
};

const remind: Operation = (request) => {
  onlyWhoPlans(request);
  const { world } = request;
  if (request.scenario === "overtaken") roundOf(request).renewalDeadline = addDays(today(), -1);
  const round = renewing(request);
  if (round.renewalDeadline < today()) throw new FakeProblem(409, "renewal-deadline-passed");
  const { memberIds } = (request.body ?? {}) as Schemas["RenewalReminder"];
  const missing = trackedOf(world, round).filter((each) => isUnfinished(each) && (!memberIds || memberIds.includes(each.member.id)));
  const [already, reminded] = [missing.filter(wasRemindedToday), missing.filter((each) => !wasRemindedToday(each))];
  for (const { member } of reminded) round.answers[member.id] = { ...round.answers[member.id], status: member.status, lastRemindedAt: now() };
  return ok<Schemas["RenewalReminderResult"]>({ reminded: accountsOf(reminded), alreadyRemindedToday: accountsOf(already) });
};
const extend: Operation = (request) => {
  onlyWhoPlans(request);
  const round = roundOf(request);
  const { renewalDeadline } = request.body as Schemas["RenewalDeadline"];
  const before = renewing(request).renewalDeadline;
  if (renewalDeadline !== before && (renewalDeadline < before || renewalDeadline < today() || renewalDeadline > round.validTo)) throw new FakeProblem(400, "invalid-request", { fields: ["renewalDeadline"] });
  if (renewalDeadline !== before) Object.assign(round, { renewalDeadline, version: round.version + 1 });
  return ok(whole(request.world, round));
};

/** What the summary says all year: a zero while no renewal is open. */
export function notContinuing({ world }: FakeRequest): Schemas["SummaryArea"] {
  const round = world.rounds.find(({ renewalOpenedAt, status }) => renewalOpenedAt && status === "planned");
  const said = round ? trackedOf(world, round).flatMap(({ member }) => (member.status === "not_continuing" ? (member.decidedAt ?? []) : [])) : [];
  const filter: Record<string, string> = round ? { roundId: round.id, status: "not_continuing" } : {};
  return { key: "renewal-not-continuing", count: said.length, oldestSince: said.sort().at(0) ?? null, inbox: { name: "renewal-tracking", filter } };
}

export const roundOperations: Operations = {
  "GET /v1/kraal/rounds": list,
  "POST /v1/kraal/rounds": create,
  "GET /v1/kraal/rounds/{id}": one,
  "PUT /v1/kraal/rounds/{id}": change,
  "POST /v1/kraal/rounds/{id}/cancel": cancel,
  "PUT /v1/kraal/rounds/{id}/members/{id}/stay": stay,
  "POST /v1/kraal/rounds/{id}/open-renewal": open,
  "GET /v1/kraal/rounds/{id}/tracking": tracking,
  "POST /v1/kraal/rounds/{id}/remind": remind,
  "PUT /v1/kraal/rounds/{id}/renewal-deadline": extend,
};
