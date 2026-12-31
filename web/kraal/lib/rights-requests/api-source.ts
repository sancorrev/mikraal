import { body, type KraalApi } from "../api/client";
import type { RightsDesk } from "./types";

export function apiRightsDesk(api: KraalApi): RightsDesk {
  const at = (id: string) => ({ params: { path: { id } } });
  return {
    open: async (signal) => (await body(api.GET("/v1/kraal/rights-requests", { params: { query: { status: "open" } }, signal }))).requests,
    closed: (signal, before) => body(api.GET("/v1/kraal/rights-requests", { params: { query: { status: "closed", before } }, signal })),
    one: (id, signal) => body(api.GET("/v1/kraal/rights-requests/{id}", { ...at(id), signal })),
    accept: (id, lastDay) => body(api.POST("/v1/kraal/rights-requests/{id}/accept", { ...at(id), body: { lastDay } })),
    reject: (id, reason) => body(api.POST("/v1/kraal/rights-requests/{id}/reject", { ...at(id), body: { reason } })),
    summary: (id, lastDay, signal) => body(api.GET("/v1/kraal/members/{id}/withdrawal-summary", { params: { path: { id }, query: { lastDay } }, signal })),
    withdraw: (id, withdrawal) => body(api.POST("/v1/kraal/members/{id}/withdrawal", { ...at(id), body: withdrawal })),
  };
}
