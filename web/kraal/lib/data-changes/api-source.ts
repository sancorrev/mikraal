import { body, type KraalApi } from "../api/client";
import type { DataChangeDesk } from "./types";

export function apiDataChanges(api: KraalApi): DataChangeDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    inbox: async (signal) => (await body(api.GET("/v1/kraal/data-change-requests", { signal }))).changeRequests,
    one: (id, signal) => body(api.GET("/v1/kraal/data-change-requests/{id}", { params: of(id), signal })),
    resolve: (id, decisions) => body(api.POST("/v1/kraal/data-change-requests/{id}/resolve", { params: of(id), body: { decisions } })),
  };
}
