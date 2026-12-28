import { familyApi } from "../family-api";
import type { Enrollment, Enrollments } from "./types";

const path = (id: string) => `/v1/family/enrollments/${encodeURIComponent(id)}`;

/** saveEnrollmentDraft, submitEnrollment, viewMyEnrollment and listMyEnrollments, as in the contract. */
export const enrollmentsApi: Enrollments = {
  save: (draft) => familyApi<Enrollment>("POST", "/v1/family/enrollments", draft),
  submit: (id) => familyApi<Enrollment>("POST", `${path(id)}/submit`),
  view: (id) => familyApi<Enrollment>("GET", path(id)),
  list: () => familyApi<{ enrollments: Enrollment[] }>("GET", "/v1/family/enrollments").then((r) => r.enrollments),
};
