import { api } from "../api";
import { apiEnrollments } from "./api-source";
import type { EnrollmentDesk } from "./types";

export const enrollments: EnrollmentDesk = apiEnrollments(api);
