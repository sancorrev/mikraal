import type { Block, NewConfirmation, PeriodMember, UpdatePeriod } from "../../update-periods/types";
import { Problem } from "../server";
import { activeChildren, myName, worldOf } from "./state";
import type { World } from "./worlds";

/** The fake update periods of package 08. */
const BLOCKS: Block[] = ["data", "guardians", "documents", "health"];
/** What was sent with each id, so sending it again answers the same. */
const sent = new WeakMap<World, Set<string>>();

function seen(w: World, period: World["updatePeriods"][number]): UpdatePeriod {
  const holder = w.holder?.groupId === w.activeGroupId ? w.holder : undefined;
  const people = [...(holder ? [holder] : []), ...activeChildren(w).filter((c) => c.myRights.some((r) => r === "view" || r === "documents"))];
  const { answers, ...rest } = period;
  return {
    ...rest,
    members: people.map((p): PeriodMember => {
      const { id, name, surnames, section, myRights } = p;
      const answer = answers[id];
      return {
        member: { id, name, surnames, section },
        isMe: p === holder,
        canConfirm: p === holder || (myRights.includes("documents") && myRights.includes("view")),
        healthOpened: w.healthOpened.has(id),
        ...(answer ? { confirmation: answer } : {}),
      };
    }),
  };
}

/** listMyUpdatePeriods */
export function updatePeriods(sessionId: string | undefined): { updatePeriods: UpdatePeriod[] } {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) return { updatePeriods: [] };
  return { updatePeriods: w.updatePeriods.map((p) => seen(w, p)).filter((p) => p.members.length > 0) };
}

/** confirmUpdatePeriod: all or nothing. */
export function confirmUpdatePeriod(sessionId: string | undefined, periodId: string, body: Record<string, unknown>): UpdatePeriod {
  const w = worldOf(sessionId);
  const period = w.updatePeriods.find((p) => p.id === periodId);
  if (!period) throw new Problem(404, "not-found");
  const { id, confirmations } = body as unknown as NewConfirmation;
  const whole = confirmations?.every((c) => BLOCKS.every((b) => c.blocks?.[b] === "unchanged" || c.blocks?.[b] === "changed"));
  if (!id || !whole || confirmations.length === 0) throw new Problem(400, "invalid-request");
  const ids = sent.get(w) ?? new Set();
  sent.set(w, ids);
  if (ids.has(id)) return seen(w, period);
  const { members } = seen(w, period);
  for (const c of confirmations) {
    const m = members.find((x) => x.member.id === c.memberId);
    if (!m) throw new Problem(404, "not-found");
    if (!m.canConfirm) throw new Problem(403, "missing-right");
    if (m.confirmation) throw new Problem(409, "update-already-confirmed");
    if (c.blocks.health === "unchanged" && !m.healthOpened) throw new Problem(409, "health-record-not-opened");
  }
  const filled = (m: string) => Boolean(w.health[m]?.approved) || w.health[m]?.changes.some((c) => c.status === "submitted");
  for (const { memberId, blocks: b } of confirmations) {
    const blocks = { ...b, health: b.health === "unchanged" && !filled(memberId) ? ("not-filled" as const) : b.health };
    period.answers[memberId] = { blocks, confirmedAt: new Date().toISOString(), confirmedBy: { name: myName(sessionId).name, isMe: true } };
  }
  ids.add(id);
  return seen(w, period);
}
