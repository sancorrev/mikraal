import type { Browser, Permission } from "../notifications/types";
import { fakeRequest } from "./client";

/** An invented phone, one per family of the simulator: real push needs Google's or Apple's servers. */
const at = async (does?: "ask" | "subscribe" | "unsubscribe") => (await fakeRequest<{ permission: Permission }>("POST", "/v1/dev/phone", { does })).permission;

export const fakeBrowser: Browser = {
  look: () => at().catch(() => "no-key" as const),
  ask: () => at("ask"),
  subscribe: async () => {
    await at("subscribe");
    return { endpoint: "https://fcm.googleapis.com/fcm/send/invented", keys: { p256dh: "invented", auth: "invented" } };
  },
  unsubscribe: async () => void (await at("unsubscribe")),
};
