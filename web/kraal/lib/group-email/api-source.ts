import { body, type KraalApi } from "../api/client";
import type { MailboxDesk } from "./types";

export function apiMailbox(api: KraalApi, goTo: (address: string) => void): MailboxDesk {
  return {
    current: (signal) => body(api.GET("/v1/kraal/email-account", { signal })),
    connect: async (provider) => goTo((await body(api.POST("/v1/kraal/email-account/connect", { body: { provider } }))).authorizationUrl),
    complete: (answer) => body(api.POST("/v1/kraal/email-account/complete", { body: answer })),
    disconnect: async () => void (await api.DELETE("/v1/kraal/email-account")),
  };
}
