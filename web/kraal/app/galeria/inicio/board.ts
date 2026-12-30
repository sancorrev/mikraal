import { FAKE_SECTIONS } from "@/lib/fake/people";

/*
 * What the server does not give yet, invented for the proposal (docs/decisiones-abiertas.md, S390): the events belong to
 * package 12 and the fees to package 13.
 */

export interface UpcomingEvent {
  id: string;
  name: string;
  from: string;
  /** Only if it lasts more than a day. */
  to?: string;
  /** Whom it is for: a section, or the whole group. */
  section?: string;
  place: string;
  time?: string;
  /** Only the kraal knows of it: families never see the councils. */
  isInternal?: boolean;
  signUp?: {
    taken: number;
    places: number;
    waiting: number;
    unsigned: number;
    /** Missing for whoever does not handle payments. */
    unpaid?: number;
    /** The families that either has not signed or has not paid. */
    toRemind: number;
  };
}

/** Amounts in cents. */
export interface Fees {
  collected: number;
  overdue: { amount: number; members: number };
  toReview: { amount: number; members: number };
  onTime: { amount: number; members: number };
}

const { cubs, troop } = FAKE_SECTIONS;

export const EVENTS: readonly UpcomingEvent[] = [
  {
    id: "autumn-outing",
    name: "Salida de otoño",
    from: "2026-11-14",
    to: "2026-11-15",
    section: troop.name,
    place: "Cercedilla",
    signUp: { taken: 18, places: 24, waiting: 0, unsigned: 5, unpaid: 3, toRemind: 6 },
  },
  { id: "meeting", name: "Reunión de sección", from: "2026-11-21", section: cubs.name, place: "Local del grupo", time: "17:30" },
  { id: "council", name: "Consejo de grupo", from: "2026-11-27", place: "Local del grupo", time: "20:00", isInternal: true },
  {
    id: "christmas-camp",
    name: "Campamento de Navidad",
    from: "2026-12-27",
    to: "2026-12-30",
    place: "Navacerrada",
    signUp: { taken: 58, places: 60, waiting: 4, unsigned: 0, unpaid: 0, toRemind: 0 },
  },
];

export const FEES: Fees = {
  collected: 324_000,
  overdue: { amount: 32_000, members: 4 },
  toReview: { amount: 18_000, members: 3 },
  onTime: { amount: 96_000, members: 17 },
};
