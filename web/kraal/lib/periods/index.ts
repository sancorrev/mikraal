import { api } from "../api";
import { apiPeriods } from "./api-source";
import type { PeriodDesk } from "./types";

export const periods: PeriodDesk = apiPeriods(api);
