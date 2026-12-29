import { body, type KraalApi } from "../api/client";
import type { HealthDesk, HealthRecords } from "./types";

export function apiHealth(api: KraalApi): HealthDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    inbox: async (signal) => (await body(api.GET("/v1/kraal/health-change-requests", { signal }))).changeRequests,
    async open(id, signal) {
      // The questions first: they are not recorded, and without them the opening would be for nothing.
      const { fields } = await body(api.GET("/v1/kraal/health-form", { signal }));
      const change = await body(api.GET("/v1/kraal/health-change-requests/{id}", { params: of(id), signal }));
      return { change, fields };
    },
    async approve(id) {
      await api.POST("/v1/kraal/health-change-requests/{id}/approve", { params: of(id) });
    },
    async adjust(id, adjustment) {
      await api.POST("/v1/kraal/health-change-requests/{id}/adjust", { params: of(id), body: adjustment });
    },
    async reject(id, familyMessage) {
      await api.POST("/v1/kraal/health-change-requests/{id}/reject", { params: of(id), body: { familyMessage } });
    },
  };
}

export const apiHealthRecords = (api: KraalApi): HealthRecords => ({
  open: (id, signal) => body(api.GET("/v1/kraal/members/{id}/health", { params: { path: { id } }, signal })),
});
