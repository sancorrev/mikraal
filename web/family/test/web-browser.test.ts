import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { webBrowser } from "@/lib/notifications/browser";

/** Only bytes: no key of anybody. */
const KEY = "AQID_-8";
const BYTES = Uint8Array.from([1, 2, 3, 255, 239]);

function browserWith({ permission = "default", current, agent = "Android", installed = false }: { permission?: NotificationPermission; current?: { key: Uint8Array }; agent?: string; installed?: boolean } = {}) {
  const subscription = (key: Uint8Array, endpoint: string) => ({ endpoint, options: { applicationServerKey: key.buffer }, unsubscribe: vi.fn(async () => true), toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: "a", auth: "b" } }) });
  const old = current && subscription(current.key, "old");
  const pushManager = { getSubscription: vi.fn(async () => old ?? null), subscribe: vi.fn(async (_: PushSubscriptionOptionsInit) => subscription(BYTES, "new")) };
  const requestPermission = vi.fn(async () => "granted" as const);
  const registration = { pushManager };
  vi.stubGlobal("Notification", { permission, requestPermission });
  vi.stubGlobal("matchMedia", () => ({ matches: installed }));
  vi.stubGlobal("window", { Notification: {}, PushManager: {} });
  vi.stubGlobal("navigator", { userAgent: agent, platform: "", maxTouchPoints: 5, serviceWorker: { ready: Promise.resolve(registration), getRegistration: async () => registration } });
  return { pushManager, requestPermission, old };
}

describe("the browser", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));

  it("without a key there is no push, whatever the phone can do", async () => {
    browserWith({ permission: "granted" });
    expect(await webBrowser("").look()).toBe("no-key");
  });
  it.each([["default", "off"], ["denied", "denied"], ["granted", "allowed"]] as const)("with the permission in %s it is %s, without asking", async (permission, state) => {
    const { requestPermission } = browserWith({ permission });
    expect(await webBrowser(KEY).look()).toBe(state);
    expect(requestPermission).not.toHaveBeenCalled();
  });
  it("an iPhone needs the app on its screen", async () => {
    browserWith({ agent: "iPhone" });
    expect(await webBrowser(KEY).look()).toBe("iphone");
    browserWith({ agent: "iPhone", installed: true });
    expect(await webBrowser(KEY).look()).toBe("off");
  });
  it("one that has no push says so", async () => {
    browserWith();
    vi.stubGlobal("window", {});
    expect(await webBrowser(KEY).look()).toBe("unsupported");
  });
  it("subscribes with the key, always to show it", async () => {
    const { pushManager } = browserWith();
    expect(await webBrowser(KEY).subscribe()).toEqual({ endpoint: "new", keys: { p256dh: "a", auth: "b" } });
    expect(pushManager.subscribe.mock.calls[0]![0]).toEqual({ userVisibleOnly: true, applicationServerKey: BYTES });
  });
  it("keeps the subscription of the same key, and changes it if the key is another", async () => {
    const same = browserWith({ current: { key: BYTES } });
    expect((await webBrowser(KEY).subscribe()).endpoint).toBe("old");
    expect(same.pushManager.subscribe).not.toHaveBeenCalled();
    const other = browserWith({ current: { key: Uint8Array.from([9, 9, 9, 9, 9]) } });
    expect((await webBrowser(KEY).subscribe()).endpoint).toBe("new");
    expect(other.old!.unsubscribe).toHaveBeenCalledOnce();
  });
  it("without a service worker it fails instead of waiting for ever", async () => {
    browserWith();
    vi.stubGlobal("navigator", { userAgent: "", serviceWorker: { ready: new Promise(() => undefined) } });
    const failed = expect(webBrowser(KEY).subscribe()).rejects.toThrow("No service worker");
    await vi.advanceTimersByTimeAsync(10_000);
    await failed;
  });
});
