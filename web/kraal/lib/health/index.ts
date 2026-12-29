import { api } from "../api";
import { apiHealth } from "./api-source";
import type { HealthDesk } from "./types";

export const health: HealthDesk = apiHealth(api);
