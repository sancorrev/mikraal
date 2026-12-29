import { body, type KraalApi } from "../api/client";
import type { LinkRequestDesk } from "./types";

export function apiLinkRequests(api: KraalApi): LinkRequestDesk {
  return {
    inbox: async (signal) => (await body(api.GET("/v1/kraal/link-requests", { signal }))).requests,
    close: (id) => body(api.POST("/v1/kraal/link-requests/{id}/handle", { params: { path: { id } } })),
  };
}
