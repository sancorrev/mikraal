import { api } from "../api";
import { apiHealth, apiHealthRecords } from "./api-source";
import type { HealthDesk, HealthRecords } from "./types";

export const health: HealthDesk = apiHealth(api);
export const healthRecords: HealthRecords = apiHealthRecords(api);
