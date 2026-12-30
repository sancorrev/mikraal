import type { Schemas } from "../api/client";

export type Activity = Schemas["KraalActivity"];
export type ActivityType = Schemas["KraalActivityType"];
export type ActivityDates = Schemas["ActivityDates"];
export type SignUpConditions = Schemas["ActivitySignUpConditions"];
export type WaitlistOrder = Schemas["WaitlistOrder"];
export type ActivityList = Schemas["KraalActivities"];
/** For whom this account can prepare activities: the server says it. */
export type ManagesFor = Schemas["ActivityManagesFor"];
export type SignupSummary = Schemas["ActivitySignupSummary"];
export type Signup = Schemas["KraalActivitySignup"];
export type Signups = Schemas["KraalActivitySignups"];
export type Candidate = Schemas["ActivitySignupCandidate"];
export type ReminderResult = Schemas["ActivityReminderResult"];
export type NewActivity = Schemas["NewActivity"];
export type ActivityEdit = Schemas["ActivityEdit"];
export type Unsaved = Schemas["UnsavedActivityAuthorization"];
export type AuthorizationPreview = Schemas["UnsavedActivityAuthorizationPreview"];
export type Wordings = Schemas["ActivityAuthorizationWordings"];

export interface Span {
  from: string;
  to: string;
}

/** What the kraal organizes and who goes. The server decides who prepares, who only looks and who signs up on the spot. */
export interface ActivityDesk {
  /** Those that touch any of these days. */
  list(span: Span, signal: AbortSignal): Promise<ActivityList>;
  one(id: string, signal: AbortSignal): Promise<Activity>;
  /** As a draft. The id is the caller's: sending it again does not make another. */
  create(activity: NewActivity): Promise<Activity>;
  edit(id: string, activity: ActivityEdit): Promise<Activity>;
  publish(id: string, version: number): Promise<Activity>;
  /** A published one is seen as cancelled; a draft is discarded. */
  cancel(id: string): Promise<Activity>;
  /** The text the families would sign with what is being written, and how many signatures would stop counting. */
  preview(unsaved: Unsaved, signal: AbortSignal): Promise<AuthorizationPreview>;
  signups(id: string, signal: AbortSignal): Promise<Signups>;
  /** Whom this account can sign up on the spot: nobody, for most. */
  candidates(id: string, signal: AbortSignal): Promise<Candidate[]>;
  signUp(id: string, signupId: string, memberId: string): Promise<Signup>;
  offer(id: string, signupId: string): Promise<Signup>;
  /** To the families with something to sign. The server leaves out whoever has already had one today. */
  remind(id: string): Promise<ReminderResult>;
}
