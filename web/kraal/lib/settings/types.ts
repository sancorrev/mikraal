import type { Schemas } from "../api/client";

export type GroupSettings = Schemas["GroupSettings"];
export type SettingsChange = Schemas["SettingsChange"];
export type Visibility = GroupSettings["visibility"];
export type PublicProfile = Schemas["KraalPublicProfile"];

/** How families find the group and ask for a place. The server decides who can change it. */
export interface SettingsDesk {
  current(signal?: AbortSignal): Promise<GroupSettings>;
  change(change: SettingsChange): Promise<GroupSettings>;
  /** Makes another link. The previous one, and every poster with its QR, stop working at once. Twice makes two. */
  renewLink(): Promise<GroupSettings>;
}
