import type { EnrollmentInbox, InboxEnrollment, Occupancy } from "./types";

/** The applications of a section, with its places. Without `place`: no section covers their age. */
export interface SectionQueue {
  place?: Occupancy;
  enrollments: InboxEnrollment[];
}

/** By section, in the order of the server, and inside each one as they came: the oldest first. */
export function bySection({ sections, enrollments }: EnrollmentInbox): SectionQueue[] {
  const known = new Set(sections.map(({ section }) => section.id));
  const queues: SectionQueue[] = sections.map((place) => ({
    place,
    enrollments: enrollments.filter((one) => one.section?.id === place.section.id),
  }));
  queues.push({ enrollments: enrollments.filter((one) => !one.section || !known.has(one.section.id)) });
  return queues.filter((queue) => queue.enrollments.length > 0);
}
