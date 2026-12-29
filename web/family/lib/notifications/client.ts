import { familyApi } from "../family-api";
import type { Devices, Preference, Preferences } from "./types";

const PREFERENCES = "/v1/family/notification-preferences";
type Answer = { preferences: Preference[] };
/** viewNotificationPreferences and changeNotificationPreferences, as in the contract. */
export const preferencesApi: Preferences = {
  view: async () => (await familyApi<Answer>("GET", PREFERENCES)).preferences,
  save: async ({ type, push, email }) => (await familyApi<Answer>("PUT", PREFERENCES, { preferences: [{ type, push, email }] })).preferences,
};

const device = (id: string) => `/v1/family/devices/${encodeURIComponent(id)}`;
/** registerDevice and removeDevice. */
export const devicesApi: Devices = {
  register: (id, { endpoint, keys }) => familyApi<void>("PUT", device(id), { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }),
  remove: (id) => familyApi<void>("DELETE", device(id)),
};
