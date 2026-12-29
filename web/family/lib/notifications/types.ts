/** As NotificationPreference and DeviceRegistration in contracts/generated/family.yaml (package 11). */
export const TOPICS = ["notices", "resolutions", "requests", "reminders", "membership"] as const;
export type Topic = (typeof TOPICS)[number];
export type Channel = "push" | "email";

export interface Choice extends Record<Channel, boolean> {
  type: Topic;
}
export interface Preference extends Choice {
  /** Both channels can be off. */
  canSilence: boolean;
}

export interface Preferences {
  view(): Promise<Preference[]>;
  /** The ones left out stay as they were. */
  save(choice: Choice): Promise<Preference[]>;
}

/** What `PushSubscription.toJSON()` gives. */
export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
export interface Devices {
  register(id: string, subscription: Subscription): Promise<void>;
  remove(id: string): Promise<void>;
}

/**
 * How this browser is for push. `no-key`: this installation of mikraal sends none. `iphone`: only from the app added to
 * its home screen. `off`: the person has not been asked yet.
 */
export type Permission = "no-key" | "unsupported" | "iphone" | "off" | "denied" | "allowed";

/** The browser's part: what a phone lets do. Another one with invented data plays it in local builds. */
export interface Browser {
  look(): Promise<Permission>;
  /** The browser's own question. Only from a press of the person. */
  ask(): Promise<Permission>;
  /** The subscription there is or, if none is good, a new one. */
  subscribe(): Promise<Subscription>;
  unsubscribe(): Promise<void>;
}

/** For this account: `on`, this phone gets its notifications. */
export type PhoneState = Exclude<Permission, "allowed"> | "on";
