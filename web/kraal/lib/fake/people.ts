import type { Schemas } from "../api/client";
import type { DestinationId } from "../navigation/destinations";
import type { PersonaId } from "./simulation";

/** Invented people. What each may open is an example to try the frame with, not a decision about permissions. */
interface Persona {
  name: string;
  surnames: string;
  email: string;
  role?: string;
  destinations: readonly DestinationId[];
  areas: readonly Schemas["SummaryArea"][];
}

const area = (key: string, count: number, oldestSince: string): Schemas["SummaryArea"] => ({
  key,
  count,
  oldestSince,
  inbox: { name: key, filter: { status: "submitted" } },
});

export const FAKE_PEOPLE: Readonly<Record<PersonaId, Persona>> = {
  "group-coordinator": {
    name: "Marta",
    surnames: "Ibáñez",
    email: "marta.ibanez@example.com",
    role: "Coordinación de grupo",
    destinations: ["applications", "roster", "families", "documents", "communication", "activities", "payments", "settings"],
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
    role: "Coordinación de Tropa",
    destinations: ["applications", "roster", "communication", "activities"],
    areas: [area("enrollments", 1, "2026-10-30T08:12:00Z")],
  },
  secretary: {
    name: "Irene",
    surnames: "Soto",
    email: "irene.soto@example.com",
    role: "Secretaría",
    destinations: ["applications", "roster", "families", "documents"],
    areas: [],
  },
  treasurer: {
    name: "Óscar",
    surnames: "Benítez",
    email: "oscar.benitez@example.com",
    role: "Tesorería",
    destinations: ["payments"],
    areas: [],
  },
  scouter: {
    name: "Alba",
    surnames: "Morales",
    email: "alba.morales@example.com",
    destinations: ["roster"],
    areas: [],
  },
};

export const FAKE_GROUP = { id: "0193f1a0-0000-7000-8000-000000000214", name: "Brezo 214", round: "2026–27" } as const;
