import { api } from "../api";
import { apiSettings } from "./api-source";
import type { SettingsDesk } from "./types";

export const settings: SettingsDesk = apiSettings(api);
