import type { Schemas } from "../api/client";

export type Enrollment = Schemas["KraalEnrollment"];
export type EnrollmentInbox = Schemas["EnrollmentInbox"];
export type InboxEnrollment = Schemas["InboxEnrollment"];
export type Occupancy = Schemas["SectionOccupancy"];
export type Admission = Schemas["Admission"];
export type Rejection = Schemas["Rejection"];
export type ApplicantGuardian = Enrollment["guardians"][number];
export type Right = Schemas["Right"];

/** The applications that wait: just sent, or in the waiting list. */
export type WaitingStatus = "submitted" | "waitlisted";

/** What the coordination does with the applications. The server decides which ones each person sees. */
export interface EnrollmentDesk {
  inbox(status: WaitingStatus, signal: AbortSignal): Promise<EnrollmentInbox>;
  one(id: string, signal?: AbortSignal): Promise<Enrollment>;
  admit(id: string, admission: Admission): Promise<Enrollment>;
  waitlist(id: string): Promise<Enrollment>;
  reject(id: string, rejection: Rejection): Promise<Enrollment>;
}
