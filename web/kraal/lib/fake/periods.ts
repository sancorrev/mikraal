import type { Schemas } from "../api/client";
import { todayIn } from "../dates";
import { memberName, type FakeMember } from "./members";
import { FakeProblem, isReached, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_GROUP, FAKE_PEOPLE, FAKE_SECTIONS } from "./people";
import type { World } from "./world";

type Period = Schemas["KraalUpdatePeriod"];
type Confirmation = Schemas["TrackedConfirmation"];

/** The answers and reminders are kept; who is pending is worked out each time. */
export interface FakePeriod extends Omit<Period, "open" | "responded" | "pending"> {
  answers: (Omit<Confirmation, "member"> & { memberId: string })[];
  remindedAt: Record<string, string>;
}

const person = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${n}`;

/** One that is open, with an answer of each kind, and an old one. */
export const fakePeriods = (): FakePeriod[] => [
  {
    id: "0193f1a0-0000-7000-8000-0000000eb001",
    sections: [],
    deadline: "2099-11-20",
    message: "Antes del campamento de otoño, comprobad que podemos llamaros y que la salud está al día.",
    openedAt: "2026-10-25T09:00:00Z",
    openedBy: { name: "Irene", surnames: "Soto" },
    answers: [
      {
        memberId: person(60),
        blocks: { data: "changed", guardians: "unchanged", documents: "unchanged", health: "changed" },
        confirmedAt: "2026-10-30T17:25:00Z",
        confirmedBy: { name: "Ana", surnames: "Campos" },
        capacity: "guardian",
      },
      {
        memberId: person(64),
        blocks: { data: "unchanged", guardians: "unchanged", documents: "unchanged", health: "not-filled" },
        confirmedAt: "2026-10-28T20:10:00Z",
        confirmedBy: { name: "Clara", surnames: "Sanz" },
        capacity: "guardian",
      },
      {
        memberId: person(65),
        blocks: { data: "unchanged", guardians: "unchanged", documents: "unchanged", health: "unchanged" },
        confirmedAt: "2026-10-26T08:40:00Z",
        confirmedBy: { name: "Sofía", surnames: "Navarro Gil" },
        capacity: "holder",
      },
    ],
    remindedAt: { [person(61)]: "2026-10-31T10:00:00Z" },
  },
  {
    id: "0193f1a0-0000-7000-8000-0000000eb002",
    sections: [FAKE_SECTIONS.cubs],
    deadline: "2026-03-15",
    message: "Revisad los datos antes de la acampada de primavera.",
    openedAt: "2026-03-01T09:00:00Z",
    openedBy: { name: "Marta", surnames: "Ibáñez" },
    closedAt: "2026-03-12T18:30:00Z",
    answers: [],
    remindedAt: {},
  },
];

const reached = ({ members }: World, { sections }: FakePeriod) =>
  members.filter(({ section }) => sections.length === 0 || sections.some(({ id }) => id === section?.id));

const pendingOf = (world: World, period: FakePeriod) =>
  reached(world, period).filter(({ id }) => !period.answers.some(({ memberId }) => memberId === id));

const today = () => todayIn(FAKE_GROUP.timeZone);
const isOpen = ({ closedAt, deadline }: FakePeriod) => closedAt === undefined && deadline >= today();

function view(world: World, period: FakePeriod): Period {
  const { answers: _, remindedAt: __, ...rest } = period;
  const pending = pendingOf(world, period).length;
  return { ...rest, open: isOpen(period), responded: reached(world, period).length - pending, pending };
}

const accounts = ({ guardians }: FakeMember) => guardians.filter(({ appState, rights }) => appState === "active" && rights.includes("notices")).length;
const wasRemindedToday = ({ remindedAt }: FakePeriod, { id }: FakeMember) => remindedAt[id]?.slice(0, 10) === now().slice(0, 10);

const sum = (members: readonly FakeMember[]) => members.reduce((total, member) => total + accounts(member), 0);

function onlyWhoManages({ persona }: FakeRequest) {
  if (!FAKE_PEOPLE[persona].reach.periods) throw new FakeProblem(403, "forbidden");
}

function periodOf(request: FakeRequest): FakePeriod {
  onlyWhoManages(request);
  const found = request.world.periods.find(({ id }) => id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}

const list: Operation = (request) => {
  onlyWhoManages(request);
  const { world } = request;
  return ok<Schemas["KraalUpdatePeriods"]>({ updatePeriods: world.periods.map((one) => view(world, one)) });
};

const open: Operation = (request) => {
  onlyWhoManages(request);
  const { world, persona } = request;
  const { id, sectionIds, deadline, message } = request.body as Schemas["NewUpdatePeriod"];
  const known = world.periods.find((one) => one.id === id);
  if (known) return ok(view(world, known));
  if (deadline < today() || !message.trim()) throw new FakeProblem(400, "invalid-request");
  const { name, surnames } = FAKE_PEOPLE[persona];
  const sections = Object.values(FAKE_SECTIONS).filter((section) => sectionIds.includes(section.id));
  const period: FakePeriod = { id, sections, deadline, message, openedAt: now(), openedBy: { name, surnames }, answers: [], remindedAt: {} };
  world.periods.unshift(period);
  return ok(view(world, period));
};

const tracking: Operation = (request) => {
  const period = periodOf(request);
  const { world, persona } = request;
  const seesHealth = (member: FakeMember) => isReached(FAKE_PEOPLE[persona].reach.health, member.section);
  const pending = pendingOf(world, period);
  return ok<Schemas["UpdateTracking"]>({
    updatePeriod: view(world, period),
    responded: period.answers.flatMap(({ memberId, blocks: { health, ...blocks }, ...answer }) => {
      const member = world.members.find(({ id }) => id === memberId);
      return member ? [{ ...answer, member: memberName(member), blocks: seesHealth(member) ? { ...blocks, health } : blocks }] : [];
    }),
    pending: pending.map((member) => ({ member: memberName(member), lastRemindedAt: period.remindedAt[member.id] })),
    remindableFamilies: isOpen(period) ? sum(pending.filter((member) => !wasRemindedToday(period, member))) : 0,
  });
};

const remind: Operation = (request) => {
  const period = periodOf(request);
  if (request.scenario === "overtaken") period.closedAt ??= now();
  if (!isOpen(period)) throw new FakeProblem(409, "update-period-closed");
  const pending = pendingOf(request.world, period);
  const [already, reminded] = [pending.filter((one) => wasRemindedToday(period, one)), pending.filter((one) => !wasRemindedToday(period, one))];
  for (const { id } of reminded) period.remindedAt[id] = now();
  return ok<Schemas["UpdateReminderResult"]>({ reminded: sum(reminded), alreadyRemindedToday: sum(already) });
};

const close: Operation = (request) => {
  const period = periodOf(request);
  if (isOpen(period)) period.closedAt = now();
  return ok(view(request.world, period));
};

export const periodOperations: Operations = {
  "GET /v1/kraal/update-periods": list,
  "POST /v1/kraal/update-periods": open,
  "GET /v1/kraal/update-periods/{id}/tracking": tracking,
  "POST /v1/kraal/update-periods/{id}/remind": remind,
  "POST /v1/kraal/update-periods/{id}/close": close,
};
