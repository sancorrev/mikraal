import { api } from "../api";
import { apiAccess } from "./api-source";
import type { Access } from "./types";

export type { Access, SessionState } from "./types";

export const access: Access = apiAccess(api, (address) => location.assign(address));
