import { api } from "../api";
import { apiLinkRequests } from "./api-source";
import type { LinkRequestDesk } from "./types";

export const linkRequests: LinkRequestDesk = apiLinkRequests(api);
