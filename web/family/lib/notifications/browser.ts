import { isInstalled, isIphone } from "../install";
import type { Browser, Permission, Subscription } from "./types";

/** The public half of the key the server signs with. Not a secret; it arrives with the configuration of the build. */
const KEY = process.env.NEXT_PUBLIC_PUSH_KEY ?? "";
/** How long the service worker may take to be ready. */
const PATIENCE = 10_000;

const answers: Record<NotificationPermission, Permission> = { default: "off", denied: "denied", granted: "allowed" };

function bytesOf(key: string) {
  const text = atob(key.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  const left = a && new Uint8Array(a);
  return left?.length === b.length && b.every((x, i) => x === left[i]);
};

/** `ready` never answers if there is no service worker, as in development. */
const worker = () =>
  Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, no) => setTimeout(() => no(new Error("No service worker")), PATIENCE))]);

function written(subscription: PushSubscription): Subscription {
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error("A subscription without its keys");
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export const webBrowser = (key = KEY): Browser => ({
  look: async () => {
    if (!key) return "no-key";
    if (isIphone() && !isInstalled()) return "iphone";
    if (!("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) return "unsupported";
    return answers[Notification.permission];
  },
  ask: async () => answers[await Notification.requestPermission()],
  subscribe: async () => {
    const { pushManager } = await worker();
    const applicationServerKey = bytesOf(key);
    const current = await pushManager.getSubscription();
    if (current && same(current.options.applicationServerKey, applicationServerKey)) return written(current);
    // The server signs with another key now: the old one gets nothing any more.
    await current?.unsubscribe();
    return written(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }));
  },
  unsubscribe: async () => {
    const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    await (await registration?.pushManager?.getSubscription())?.unsubscribe();
  },
});
