import type { Choice, Permission, Preference } from "../../notifications/types";
import { Problem } from "../server";
import { worldOf } from "./state";

/** Invented phone and preferences (package 11). */
export function phoneDoes(sessionId: string | undefined, does: unknown): { permission: Permission } {
  const w = worldOf(sessionId);
  if (does === "ask" && w.phone === "off") w.phone = w.phoneAnswer;
  return { permission: w.phone };
}

export function register(sessionId: string | undefined, id: string, { endpoint, keys }: Record<string, unknown>) {
  const { p256dh, auth } = (keys ?? {}) as Record<string, unknown>;
  if (typeof endpoint !== "string" || !endpoint || !p256dh || !auth) throw new Problem(400, "invalid-request");
  worldOf(sessionId).devices.add(id);
}
export const remove = (sessionId: string | undefined, id: string) => void worldOf(sessionId).devices.delete(id);

export const preferences = (sessionId: string | undefined): { preferences: Preference[] } => ({ preferences: worldOf(sessionId).preferences });

export function change(sessionId: string | undefined, { preferences: choices }: Record<string, unknown>) {
  const w = worldOf(sessionId);
  if (!Array.isArray(choices) || choices.length === 0) throw new Problem(400, "invalid-request");
  const next = w.preferences.map((p) => ({ ...p, ...(choices as Choice[]).find((c) => c.type === p.type), canSilence: p.canSilence }));
  if (next.some((p) => !p.canSilence && !p.push && !p.email)) throw new Problem(400, "notification-channel-required");
  w.preferences = next;
  return preferences(sessionId);
}
