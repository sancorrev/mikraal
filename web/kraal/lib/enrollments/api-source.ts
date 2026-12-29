import { body, type KraalApi } from "../api/client";
import type { EnrollmentDesk } from "./types";

export function apiEnrollments(api: KraalApi): EnrollmentDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    inbox: (status, signal) => body(api.GET("/v1/kraal/enrollments", { params: { query: { status } }, signal })),
    one: (id, signal) => body(api.GET("/v1/kraal/enrollments/{id}", { params: of(id), signal })),
    admit: (id, admission) => body(api.POST("/v1/kraal/enrollments/{id}/admit", { params: of(id), body: admission })),
    waitlist: (id) => body(api.POST("/v1/kraal/enrollments/{id}/waitlist", { params: of(id) })),
    reject: (id, rejection) => body(api.POST("/v1/kraal/enrollments/{id}/reject", { params: of(id), body: rejection })),
  };
}
