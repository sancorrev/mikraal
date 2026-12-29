import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/http";
import { phoneWith } from "@/lib/notifications/phone";
import type { Permission, Subscription } from "@/lib/notifications/types";

const [CARLA, SERGIO] = ["0193f1a0-0000-7000-8000-000000000001", "0193f1a0-0000-7000-8000-000000000002"];
const SUBSCRIPTION: Subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/made-up", keys: { p256dh: "made-up", auth: "made-up" } };

function setup(permission: Permission = "off", answer: Permission = "allowed") {
  const done: string[] = [];
  let kept: string | null = null;
  const now = { permission };
  const browser = {
    look: async () => now.permission,
    ask: vi.fn(async () => {
      done.push("ask");
      return (now.permission = answer);
    }),
    subscribe: vi.fn(async () => SUBSCRIPTION),
    unsubscribe: vi.fn(async () => void done.push("unsubscribe")),
  };
  const devices = {
    register: vi.fn(async (id: string, _: Subscription) => void done.push(`register ${id}`)),
    remove: vi.fn(async (id: string) => void done.push(`remove ${id}`)),
  };
  const shelf = { get: () => kept, set: (v: string | null) => void (kept = v) };
  return { phone: phoneWith(browser, devices, shelf), browser, devices, done, now, kept: () => kept };
}
const idOf = (s: ReturnType<typeof setup>) => (JSON.parse(s.kept()!) as { id: string }).id;

describe("this phone's notifications", () => {
  it("looking, or opening the app, never asks for the permission", async () => {
    const s = setup();
    expect(await s.phone.state(CARLA)).toBe("off");
    await s.phone.renew(CARLA);
    expect(s.done).toEqual([]);
  });
  it("turning them on asks first, registers and says whose without writing it down", async () => {
    const s = setup();
    expect(await s.phone.turnOn(CARLA)).toBe("on");
    expect(s.done).toEqual(["ask", `register ${idOf(s)}`]);
    expect(await s.phone.state(CARLA)).toBe("on");
    expect(s.kept()).not.toContain(CARLA);
    expect(s.kept()).not.toContain("made-up");
  });
  it("turning them on again, the same id", async () => {
    const s = setup();
    await s.phone.turnOn(CARLA);
    const id = idOf(s);
    await s.phone.turnOn(CARLA);
    expect(idOf(s)).toBe(id);
  });
  it.each(["denied", "off"] as const)("if the answer is %s, nothing is registered", async (answer) => {
    const s = setup("off", answer);
    expect(await s.phone.turnOn(CARLA)).toBe(answer);
    expect(s.devices.register).not.toHaveBeenCalled();
    expect(s.kept()).toBeNull();
  });
  it("if the server does not take it, it is not on and the browser is left without it", async () => {
    const s = setup();
    s.devices.register.mockRejectedValueOnce(new ApiError("unavailable", 503));
    await expect(s.phone.turnOn(CARLA)).rejects.toThrow();
    expect(await s.phone.state(CARLA)).toBe("off");
    expect(s.browser.unsubscribe).toHaveBeenCalledOnce();
  });
  it("each time the app opens it is registered again, with the same id", async () => {
    const s = setup();
    await s.phone.turnOn(CARLA);
    await s.phone.renew(CARLA);
    expect(s.devices.register.mock.calls.map(([id]) => id)).toEqual([idOf(s), idOf(s)]);
  });
  it("without a connection it stays on, and is renewed another time; if it is refused, it is not on", async () => {
    const s = setup();
    await s.phone.turnOn(CARLA);
    s.devices.register.mockRejectedValueOnce(new ApiError("offline", 0));
    await s.phone.renew(CARLA);
    expect(await s.phone.state(CARLA)).toBe("on");
    s.devices.register.mockRejectedValueOnce(new ApiError("invalid-request", 400));
    await s.phone.renew(CARLA);
    expect(await s.phone.state(CARLA)).toBe("off");
  });
  it("if the permission is taken away in the settings, the server is told", async () => {
    const s = setup();
    await s.phone.turnOn(CARLA);
    const id = idOf(s);
    s.now.permission = "denied";
    await s.phone.renew(CARLA);
    expect(s.done).toContain(`remove ${id}`);
    expect(s.kept()).toBeNull();
  });
  it("somebody else on the same phone does not get the previous person's, nor finds it on", async () => {
    const s = setup();
    await s.phone.turnOn(CARLA);
    expect(await s.phone.state(SERGIO)).toBe("off");
    await s.phone.renew(SERGIO);
    expect(s.devices.register).toHaveBeenCalledOnce();
    expect(s.browser.unsubscribe).toHaveBeenCalledOnce();
    expect(s.kept()).toBeNull();
  });
  it("signing out removes it, and even without an answer the browser is left without it", async () => {
    const s = setup();
    await s.phone.turnOn(CARLA);
    s.devices.remove.mockRejectedValueOnce(new ApiError("unavailable", 503));
    await s.phone.leave();
    expect(s.devices.remove).toHaveBeenCalledOnce();
    await s.phone.forget();
    expect(s.browser.unsubscribe).toHaveBeenCalledOnce();
    expect(await s.phone.state(CARLA)).toBe("off");
  });
  it("what is kept and cannot be read is as if there were nothing", async () => {
    const s = setup("allowed");
    const phone = phoneWith(s.browser, s.devices, { get: () => "{broken", set: () => undefined });
    expect(await phone.state(CARLA)).toBe("off");
    await phone.leave();
    expect(s.devices.remove).not.toHaveBeenCalled();
  });
});
