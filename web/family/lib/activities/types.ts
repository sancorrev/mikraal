/** As FamilyCalendar, FamilyActivity and the rest of package 12 in contracts/generated/family.yaml. */
import type { SectionSummary } from "../enrollment/types";
import type { ShownText } from "../signatures/types";

export type ActivityType = "meeting" | "outing" | "camp" | "general";
export type SignupStatus = "accepted" | "waiting" | "place-offered" | "authorization-pending" | "cancelled" | "expired" | "declined";
export type SignupAuthorization = "signed" | "to-sign" | "to-sign-again";

/** By the group's clock. Without `startTime`, it takes the whole days. */
export interface ActivityDates {
  startDate: string;
  startTime?: string;
  endDate: string;
  endTime?: string;
}

interface Told {
  id: string;
  version: number;
  type: ActivityType;
  status: "published" | "cancelled";
  title: string;
  allSections: boolean;
  /** Empty if it is for the whole group. */
  sections: SectionSummary[];
  dates: ActivityDates;
  place?: string;
}

interface Called {
  id: string;
  name: string;
  /** The account's own record. */
  isMe: boolean;
  /** This account can act for them here. */
  canSignUp: boolean;
}

export interface CalendarMember extends Called {
  signupStatus?: SignupStatus;
  authorization?: SignupAuthorization;
}

export interface CalendarActivity extends Told {
  takesSignups: boolean;
  /** `open` says nothing of whether there are places. */
  signUp?: { open: boolean; until?: string };
  /** Of mine, those it is for. */
  members: CalendarMember[];
}

export interface FamilyCalendar {
  timeZone: string;
  activities: CalendarActivity[];
}

export interface Signup {
  id: string;
  activityId: string;
  memberId: string;
  status: SignupStatus;
  authorization?: SignupAuthorization;
  /** With `place-offered`: until when it can be accepted. */
  offeredUntil?: string;
  complete: boolean;
  canCancel: boolean;
}

export interface ActivityMember extends Called {
  /** Whether the activity is for them. */
  called: boolean;
  reason?: "other-section" | "missing-right";
  whoCanSign: string[];
  signup?: Signup;
}

export interface SignUpConditions {
  open: boolean;
  closedReason?: "deadline-passed" | "started" | "cancelled";
  until?: string;
  priceCents: number;
  /** If it can be paid in parts: what whoever signs up today would pay, and when. Two or more only if there is something to choose. */
  instalments?: { dueDate: string; amountCents: number }[];
  places?: number;
  freePlaces?: number;
  /** One can only join the waiting list. */
  full: boolean;
  waitlist?: "arrival" | "coordination";
}

export interface FamilyActivity extends Told {
  timeZone: string;
  description?: string;
  whatToBring?: string;
  organizer?: { name: string; surnames: string };
  signUp?: SignUpConditions;
  /** All of mine, also those it is not for. */
  members: ActivityMember[];
}

export interface ActivityAuthorization extends ShownText {
  activityId: string;
  version: number;
  text: string;
  memberId: string;
  memberName: string;
  memberSurnames: string;
  canSign: boolean;
  whoCanSign: string[];
}

export interface NewSignup {
  /** UUIDv7 made by the app: the same one again never makes a second signup. */
  id: string;
  memberId: string;
}

export interface CalendarRange {
  from: string;
  to: string;
  memberId?: string;
}

/** Whether there is a link. Its address is only given when it is made. */
export interface CalendarLink {
  active: boolean;
  createdAt?: string;
}
export interface NewCalendarLink {
  url: string;
  createdAt: string;
}

/** Errors are `ApiError`: offline, server, and those of each operation in the contract. */
export interface Activities {
  calendar(range: CalendarRange): Promise<FamilyCalendar>;
  view(id: string): Promise<FamilyActivity>;
  authorization(id: string, memberId: string, language: string): Promise<ActivityAuthorization>;
  /** All or nothing. */
  signUp(id: string, shown: ShownText, items: NewSignup[]): Promise<Signup[]>;
  joinWaitlist(id: string, item: NewSignup): Promise<Signup>;
  /** An offered place, one the kraal made, or signing again. `signatureId` is made by the app. */
  authorize(signupId: string, shown: ShownText, signatureId: string): Promise<Signup>;
  cancel(signupId: string): Promise<Signup>;
}

export interface CalendarLinks {
  view(): Promise<CalendarLink>;
  /** It takes the place of the one there was. */
  create(): Promise<NewCalendarLink>;
  revoke(): Promise<void>;
}
