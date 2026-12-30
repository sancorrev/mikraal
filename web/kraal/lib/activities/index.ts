import { api } from "../api";
import { apiActivities } from "./api-source";
import type { ActivityDesk } from "./types";

export const activities: ActivityDesk = apiActivities(api);
