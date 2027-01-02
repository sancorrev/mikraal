import type { Schemas } from "../api/client";

export type GroupMailbox = Schemas["EmailAccount"];
export type MailProvider = Schemas["EmailProvider"];

/** The mailbox the group's mails leave from. Never any credential: they stay in the server. */
export interface MailboxDesk {
  current(signal: AbortSignal): Promise<GroupMailbox>;
  /** To the provider's page, where the group allows sending and nothing else. */
  connect(provider: MailProvider): Promise<void>;
  /** With what the provider sent back. Once. */
  complete(answer: ProviderAnswer): Promise<GroupMailbox>;
  disconnect(): Promise<void>;
}

export interface ProviderAnswer {
  state: string;
  code: string;
}
