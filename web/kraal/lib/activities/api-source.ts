import { body, type KraalApi } from "../api/client";
import type { ActivityDesk } from "./types";

export function apiActivities(api: KraalApi): ActivityDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    list: (span, signal) => body(api.GET("/v1/kraal/activities", { params: { query: span }, signal })),
    one: (id, signal) => body(api.GET("/v1/kraal/activities/{id}", { params: of(id), signal })),
    create: (activity) => body(api.POST("/v1/kraal/activities", { body: activity })),
    edit: (id, activity) => body(api.PUT("/v1/kraal/activities/{id}", { params: of(id), body: activity })),
    publish: (id, version) => body(api.POST("/v1/kraal/activities/{id}/publish", { params: of(id), body: { version } })),
    cancel: (id) => body(api.POST("/v1/kraal/activities/{id}/cancel", { params: of(id) })),
    preview: (unsaved, signal) => body(api.POST("/v1/kraal/activities/authorization-preview", { body: unsaved, signal })),
    signups: (id, signal) => body(api.GET("/v1/kraal/activities/{id}/signups", { params: of(id), signal })),
    candidates: async (id, signal) => (await body(api.GET("/v1/kraal/activities/{id}/signup-candidates", { params: of(id), signal }))).members,
    signUp: (id, signupId, memberId) => body(api.POST("/v1/kraal/activities/{id}/signups", { params: of(id), body: { id: signupId, memberId } })),
    offer: (id, signupId) => body(api.POST("/v1/kraal/activities/{id}/signups/{signupId}/offer", { params: { path: { id, signupId } } })),
    remind: (id) => body(api.POST("/v1/kraal/activities/{id}/remind", { params: of(id) })),
  };
}
