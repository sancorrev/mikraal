import type { Schemas } from "../api/client";
import type { PersonaId } from "./simulation";

/** Invented people, each with what the server offers to their position today. The server decides it, not this list. */
interface Persona {
  name: string;
  surnames: string;
  email: string;
  roles: readonly Schemas["WorkspaceRole"][];
  destinations: readonly Schemas["WorkspaceDestination"][];
  areas: readonly Schemas["SummaryArea"][];
}

const area = (key: string, count: number, oldestSince: string): Schemas["SummaryArea"] => ({
  key,
  count,
  oldestSince,
  inbox: { name: key, filter: { status: "submitted" } },
});

const TROOP: Schemas["SectionSummary"] = { id: "0193f1a0-0000-7000-8000-0000000005e3", name: "Tropa", type: "troop" };

export const FAKE_PEOPLE: Readonly<Record<PersonaId, Persona>> = {
  "group-coordinator": {
    name: "Marta",
    surnames: "Ibáñez",
    email: "marta.ibanez@example.com",
    roles: [{ role: "group_coordinator" }],
    destinations: ["applications", "roster", "families", "documents", "communication", "settings"],
    areas: [
      area("enrollments", 5, "2026-10-28T17:20:00Z"),
      area("documents", 3, "2026-11-01T09:05:00Z"),
      area("data-changes", 1, "2026-11-02T20:41:00Z"),
    ],
  },
  "section-coordinator": {
    name: "Nuria",
    surnames: "Pardo",
    email: "nuria.pardo@example.com",
    roles: [{ role: "section_coordinator", section: TROOP }],
    destinations: ["applications", "roster", "documents", "communication"],
    areas: [area("enrollments", 1, "2026-10-30T08:12:00Z")],
  },
  secretary: {
    name: "Irene",
    surnames: "Soto",
    email: "irene.soto@example.com",
    roles: [{ role: "secretary" }],
    destinations: ["applications", "roster", "families", "documents", "communication"],
    areas: [],
  },
  treasurer: {
    name: "Óscar",
    surnames: "Benítez",
    email: "oscar.benitez@example.com",
    roles: [{ role: "treasurer" }],
    destinations: [],
    areas: [],
  },
  scouter: {
    name: "Alba",
    surnames: "Morales",
    email: "alba.morales@example.com",
    roles: [{ role: "scouter", section: TROOP }],
    destinations: ["roster", "documents", "communication"],
    areas: [],
  },
};

export const FAKE_GROUP = {
  id: "0193f1a0-0000-7000-8000-000000000214",
  name: "Brezo 214",
  timeZone: "Europe/Madrid",
  round: { id: "0193f1a0-0000-7000-8000-000000002627", name: "2026–27" },
} as const;
