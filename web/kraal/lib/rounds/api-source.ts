import { body, type KraalApi } from "../api/client";
import type { RoundDesk } from "./types";

export function apiRounds(api: KraalApi): RoundDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    list: async (signal) => (await body(api.GET("/v1/kraal/rounds", { signal }))).rounds,
    one: (id, signal) => body(api.GET("/v1/kraal/rounds/{id}", { params: of(id), signal })),
    create: (round) => body(api.POST("/v1/kraal/rounds", { body: round })),
    change: (id, change) => body(api.PUT("/v1/kraal/rounds/{id}", { params: of(id), body: change })),
    cancel: (id) => body(api.POST("/v1/kraal/rounds/{id}/cancel", { params: of(id) })),
    setStay: (id, memberId, stays) => body(api.PUT("/v1/kraal/rounds/{id}/members/{memberId}/stay", { params: { path: { id, memberId } }, body: { stays } })),
    openRenewal: ({ id, version }, acceptOverCapacity) => body(api.POST("/v1/kraal/rounds/{id}/open-renewal", { params: of(id), body: { version, acceptOverCapacity } })),
    tracking: (id, signal) => body(api.GET("/v1/kraal/rounds/{id}/tracking", { params: of(id), signal })),
    remind: (id, memberIds) => body(api.POST("/v1/kraal/rounds/{id}/remind", { params: of(id), body: { memberIds } })),
    extend: (id, renewalDeadline) => body(api.PUT("/v1/kraal/rounds/{id}/renewal-deadline", { params: of(id), body: { renewalDeadline } })),
  };
}
