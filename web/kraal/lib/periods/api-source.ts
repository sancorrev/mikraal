import { body, type KraalApi } from "../api/client";
import type { PeriodDesk } from "./types";

export function apiPeriods(api: KraalApi): PeriodDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    list: async (signal) => (await body(api.GET("/v1/kraal/update-periods", { signal }))).updatePeriods,
    open: (period) => body(api.POST("/v1/kraal/update-periods", { body: period })),
    tracking: (id, signal) => body(api.GET("/v1/kraal/update-periods/{id}/tracking", { params: of(id), signal })),
    remind: (id) => body(api.POST("/v1/kraal/update-periods/{id}/remind", { params: of(id), body: {} })),
    close: (id) => body(api.POST("/v1/kraal/update-periods/{id}/close", { params: of(id) })),
  };
}
