import { t as text } from "@mikraal/common/i18n";
import { describe, expect, it } from "vitest";
import type { Translate } from "@/lib/health/describe";
import { arrivesByEmail, lostWithoutPush, mustKeep, withoutEmail } from "@/lib/notifications/describe";
import type { Preference } from "@/lib/notifications/types";

const t: Translate = (key, values) => text(key, "es-ES", values);
const all: Preference[] = (["notices", "resolutions", "requests", "reminders", "membership"] as const).map((type) => ({ type, push: true, email: true, canSilence: type === "reminders" }));
const choose = (type: Preference["type"], push: boolean, email: boolean) => all.map((p) => (p.type === type ? { ...p, push, email } : p));

describe("what is said of the email", () => {
  it("that everything arrives, only if nothing was left just for the phone", () => {
    expect(arrivesByEmail(all)).toBe(true);
    expect(arrivesByEmail(choose("notices", true, false))).toBe(false);
    expect(withoutEmail(t, "es-ES", choose("membership", true, false), true)).toBe("«Cambios en tu ficha»");
  });
  it("what the person silenced is not missing", () => {
    expect(arrivesByEmail(choose("reminders", false, false))).toBe(true);
    expect(withoutEmail(t, "es-ES", choose("reminders", false, false), false)).toBeUndefined();
  });
  it("without push anywhere, only reminders can be lost", () => {
    expect(lostWithoutPush(t, "es-ES", choose("notices", true, false), false)).toBeUndefined();
    expect(lostWithoutPush(t, "es-ES", choose("reminders", true, false), false)).toBe("«Recordatorios»");
  });
  it("one channel has to be left, except for reminders", () => {
    expect(mustKeep(choose("notices", false, false)[0]!, "email")).toBe("notifications.keepPush");
    expect(mustKeep(choose("notices", false, false)[0]!, "push")).toBe("notifications.keepEmail");
    expect(mustKeep(choose("notices", false, true)[0]!, "push")).toBeUndefined();
    expect(mustKeep(choose("reminders", false, false)[3]!, "email")).toBeUndefined();
  });
});
