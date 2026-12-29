import type { Admission, ApplicantGuardian, Enrollment, Occupancy, Right } from "./types";

/** In the order they are read out. */
export const RIGHTS: readonly Right[] = ["view", "documents", "sign", "pay", "notices", "pickup"];

/** What each guardian will be able to do, by their index in the application. */
export type RightsByGuardian = Readonly<Record<number, readonly Right[]>>;

/** Everything for whoever applied and nothing for the others, until the coordination says so (package 04). */
export const startingRights = (guardians: readonly ApplicantGuardian[]): RightsByGuardian =>
  Object.fromEntries(guardians.map(({ index, applicant }) => [index, applicant ? RIGHTS : []]));

export const withRight = (rights: RightsByGuardian, index: number, right: Right, isGiven: boolean): RightsByGuardian => ({
  ...rights,
  [index]: RIGHTS.filter((one) => (one === right ? isGiven : rights[index]?.includes(one))),
});

/** What is said before admitting over the cap: «Tropa pasará a 25 de 24». Nothing if there is room or no cap. */
export function overCapacity(place: Occupancy | undefined): { next: number; capacity: number } | undefined {
  if (place?.capacity === undefined || place.taken < place.capacity) return undefined;
  return { next: place.taken + 1, capacity: place.capacity };
}

export interface AdmissionChoice {
  sectionId: string;
  rights: RightsByGuardian;
  confirmsOverCapacity: boolean;
}

/** The section only goes when it is not the application's own: then the server keeps the one it worked out. */
export function admissionOf(enrollment: Enrollment, { sectionId, rights, confirmsOverCapacity }: AdmissionChoice): Admission {
  return {
    ...(sectionId !== enrollment.section?.id && { sectionId }),
    ...(confirmsOverCapacity && { confirmOverCapacity: true }),
    rights: enrollment.guardians.map(({ index }) => ({ index, rights: [...(rights[index] ?? [])] })),
  };
}

/** How an application comes to be from somebody of age: they sent it themselves, or their family did. */
export type AdultCase = "none" | "self" | "by-family";

export const adultCase = ({ forWhom, notices }: Pick<Enrollment, "forWhom" | "notices">): AdultCase =>
  forWhom === "self" ? "self" : notices.includes("adult") ? "by-family" : "none";
