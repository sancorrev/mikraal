import { api } from "../api";
import { apiRoster } from "./api-source";
import type { RosterDesk } from "./types";

export const roster: RosterDesk = apiRoster(api);
