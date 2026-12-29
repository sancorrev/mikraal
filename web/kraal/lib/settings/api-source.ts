import { body, type KraalApi } from "../api/client";
import type { SettingsDesk } from "./types";

export function apiSettings(api: KraalApi): SettingsDesk {
  return {
    current: (signal) => body(api.GET("/v1/kraal/settings", { signal })),
    change: (change) => body(api.PUT("/v1/kraal/settings", { body: change })),
    renewLink: () => body(api.POST("/v1/kraal/settings/link")),
  };
}
