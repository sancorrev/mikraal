import { FAKE_SECTIONS } from "@/lib/fake/people";
import type { RequestArea } from "@/lib/requests/areas";
import type { Role } from "@/lib/workspace/types";

/*
 * What the server does not give yet, invented for the proposal (docs/decisiones-abiertas.md, S390): the fees belong to
 * package 13 and the events to package 12. The numbers of the requests that wait are not here: those are the real ones.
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

export interface Places {
  section: string;
  taken: number;
  /** Missing without a cap. */
  cap?: number;
}

export interface Board {
  /** The section it is about, for whoever has only one. */
  section?: string;
  members: number;
  /** How many have all their documents up to date. */
  documented: number;
  events: readonly UpcomingEvent[];
  fees?: Fees;
  /** How the requests of the round ended. */
  settled?: Partial<Record<RequestArea, { accepted: number; rejected: number }>>;
  places?: readonly Places[];
}

const { beavers, cubs, troop, rovers } = FAKE_SECTIONS;

const EVENTS: readonly UpcomingEvent[] = [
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

const FEES: Fees = {
  collected: 324_000,
  overdue: { amount: 32_000, members: 4 },
  toReview: { amount: 18_000, members: 3 },
  onTime: { amount: 96_000, members: 17 },
};

const WHOLE_GROUP: Board = {
  members: 65,
  documented: 48,
  events: EVENTS,
  fees: FEES,
  settled: {
    enrollments: { accepted: 21, rejected: 2 },
    documents: { accepted: 87, rejected: 9 },
    health: { accepted: 14, rejected: 1 },
    "data-changes": { accepted: 12, rejected: 1 },
    "link-requests": { accepted: 6, rejected: 3 },
  },
  places: [
    { section: beavers.name, taken: 9, cap: 18 },
    { section: cubs.name, taken: 21, cap: 24 },
    { section: troop.name, taken: 24, cap: 24 },
    { section: rovers.name, taken: 11 },
  ],
};

const withoutPayments = (event: UpcomingEvent): UpcomingEvent =>
  event.signUp ? { ...event, signUp: { ...event.signUp, unpaid: undefined, toRemind: event.signUp.unsigned } } : event;

/** Stands for the server, that will decide what each position gets. An example, not a decision on permissions. */
export function boardOf(roles: readonly Role[]): Board {
  const has = (role: Role["role"]) => roles.some((one) => one.role === role);
  if (has("group_coordinator")) return WHOLE_GROUP;
  if (has("treasurer")) return { ...WHOLE_GROUP, settled: undefined, places: undefined };
  const events = EVENTS.map(withoutPayments);
  if (has("secretary")) return { ...WHOLE_GROUP, events, fees: undefined };
  return {
    section: troop.name,
    members: 24,
    documented: 15,
    events: events.filter(({ section }) => !section || section === troop.name),
    settled: has("section_coordinator")
      ? { enrollments: { accepted: 7, rejected: 1 }, documents: { accepted: 31, rejected: 4 }, health: { accepted: 5, rejected: 0 } }
      : undefined,
    places: [{ section: troop.name, taken: 24, cap: 24 }],
  };
}
