import type { Schemas } from "../api/client";
import type { PersonaId } from "./simulation";

/** What each position decides in the fake server: `undefined`, nothing; `all`, the whole group. */
interface Reach {
  /** Whom they see in the roster. */
  roster?: "all" | readonly string[];
  /** The sections whose applications they decide. */
  enrollments?: "all" | readonly string[];
  medical?: "all" | readonly string[];
  administrative?: "all";
  /** Whose health records they see and review. */
  health?: "all" | readonly string[];
  /** Whose changes of data they answer. */
  dataChanges?: "all";
  /** Whether they ask the families to review their data. */
  periods?: true;
  /** Whether they invite the families and see who asks to be linked. */
  families?: true;
  /** Whether they change what each guardian can do. */
  rights?: true;
  /** Whose activities they see, whose they prepare and whom they sign up on the spot. */
  activities?: { sees: "all" | readonly string[]; manages?: "all" | readonly string[]; signsUp?: readonly string[] };
  /** Whether they handle the group's money. */
  payments?: true;
  /** Areas with no screen yet: only their number. */
  others: readonly Schemas["SummaryArea"][];
}

/** Invented people, each with what the server offers to their position today. The server decides it, not this list. */
interface Persona {
  name: string;
  surnames: string;
  email: string;
  roles: readonly Schemas["WorkspaceRole"][];
  destinations: readonly Schemas["WorkspaceDestination"][];
  reach: Reach;
}

const section = (id: string, name: string, type: Schemas["SectionSummary"]["type"]): Schemas["SectionSummary"] => ({
  id: `0193f1a0-0000-7000-8000-0000000005${id}`,
  name,
  type,
});

export const FAKE_SECTIONS = {
  beavers: section("e1", "Castores", "beavers"),
  cubs: section("e2", "Manada", "cubs"),
  troop: section("e3", "Tropa", "troop"),
  rovers: section("e5", "Clan", "rovers"),
} as const;

const TROOP = FAKE_SECTIONS.troop;

export const FAKE_PEOPLE: Readonly<Record<PersonaId, Persona>> = {
  "group-coordinator": {
    name: "Marta",
    surnames: "Ibáñez",
    email: "marta.ibanez@example.com",
    roles: [{ role: "group_coordinator" }],
    destinations: ["applications", "roster", "families", "documents", "communication", "activities", "payments", "settings"],
    reach: {
      roster: "all",
      enrollments: "all",
      medical: "all",
      administrative: "all",
      health: "all",
      dataChanges: "all",
      periods: true,
      families: true,
      rights: true,
      activities: { sees: "all", manages: "all" },
      payments: true,
      others: [
        { key: "renewal-not-continuing", count: 1, oldestSince: "2026-11-04T18:20:00Z", inbox: { name: "renewal-not-continuing", filter: {} } },
      ],
    },
  },
  "section-coordinator": {
    name: "Nuria",
    surnames: "Pardo",
    email: "nuria.pardo@example.com",
    roles: [{ role: "section_coordinator", section: TROOP }],
    destinations: ["applications", "roster", "documents", "communication", "activities"],
    reach: { roster: [TROOP.id], enrollments: [TROOP.id], medical: [TROOP.id], health: [TROOP.id], activities: { sees: [TROOP.id], manages: [TROOP.id] }, others: [] },
  },
  secretary: {
    name: "Irene",
    surnames: "Soto",
    email: "irene.soto@example.com",
    roles: [{ role: "secretary" }],
    destinations: ["applications", "roster", "families", "documents", "communication", "activities"],
    reach: { roster: "all", administrative: "all", dataChanges: "all", periods: true, families: true, activities: { sees: "all" }, others: [] },
  },
  treasurer: {
    name: "Óscar",
    surnames: "Benítez",
    email: "oscar.benitez@example.com",
    roles: [{ role: "treasurer" }],
    destinations: ["payments"],
    reach: { payments: true, others: [] },
  },
  scouter: {
    name: "Alba",
    surnames: "Morales",
    email: "alba.morales@example.com",
    roles: [{ role: "scouter", section: TROOP }],
    destinations: ["roster", "documents", "communication", "activities"],
    reach: { roster: [TROOP.id], activities: { sees: [TROOP.id], signsUp: [TROOP.id] }, others: [] },
  },
};

export const FAKE_ACCOUNT_ID = "0193f1a0-0000-7000-8000-00000000a001";
/** Somebody else of the same kraal. */
export const FAKE_COLLEAGUE_ID = "0193f1a0-0000-7000-8000-00000000a002";

export const FAKE_GROUP = {
  id: "0193f1a0-0000-7000-8000-000000000214",
  name: "Brezo 214",
  timeZone: "Europe/Madrid",
  round: { id: "0193f1a0-0000-7000-8000-000000002627", name: "2026–27" },
} as const;

/** The other one of whoever works in two. */
export const FAKE_OTHER_GROUP = { ...FAKE_GROUP, id: "0193f1a0-0000-7000-8000-000000000077", name: "Drago 77", timeZone: "Atlantic/Canary" } as const;
