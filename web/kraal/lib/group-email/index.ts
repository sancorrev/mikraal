import { api } from "../api";
import { apiMailbox } from "./api-source";
import type { MailboxDesk } from "./types";

export const mailbox: MailboxDesk = apiMailbox(api, (address) => location.assign(address));
