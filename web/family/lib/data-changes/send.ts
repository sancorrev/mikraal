import { ApiError } from "../http";
import type { SendId } from "../send-id";
import { requestOf, stampOf } from "./request";
import type { DataChanges, DataChangesApi, MemberData, NewDataChange } from "./types";

/** Somebody whose data changes. */
export interface Target {
  /** The place of their record. */
  place: string;
  name: string;
  /** What there was on screen. */
  changes: DataChanges;
  /** What the record should say. */
  written: MemberData;
}

/** Why somebody's change did not arrive. The last two are the server's answer: only it can change them. */
export type Reason = "offline" | "server" | "not-able" | "wrong";

/** Somebody whose change reached the group, and the request that carries it. */
export interface Arrived {
  place: string;
  name: string;
  requestId: string;
}

export type Outcome =
  | { kind: "sent"; arrived: Arrived[] }
  /** Somebody else asked for something, or the group answered: nothing of theirs was sent. */
  | { kind: "moved"; now: Record<string, DataChanges> }
  /** `left` are names. Trying again only sends those. */
  | { kind: "failed"; why: Reason; arrived: Arrived[]; left: string[] };

function reasonOf(e: unknown): Reason {
  const { code, status } = e instanceof ApiError ? e : { code: "", status: 500 };
  if (status === 403 || status === 404) return "not-able";
  if (status === 400) return "wrong";
  return code === "offline" ? "offline" : "server";
}
const isRefusal = (why: Reason) => why === "not-able" || why === "wrong";

type Attempt = Target & { request: NewDataChange; now?: DataChanges; there: boolean; why?: Reason };

/**
 * Sends the changes of one or several people: a request each, as the contract asks. All are read again first, and if
 * anything is not as it was on screen nothing is sent, because a request takes the place of the open one without saying so
 * (decision S301). What the server refuses of one person does not hold the others back; when it does not answer, it stops.
 */
export async function sendChanges(targets: readonly Target[], api: DataChangesApi, idOf: (place: string) => SendId): Promise<Outcome> {
  const wanted = targets.flatMap((target): Attempt[] => {
    const request = requestOf(target.changes, target.written);
    return request ? [{ ...target, request: { ...request, id: idOf(target.place).of(request) }, there: false }] : [];
  });
  await Promise.all(
    wanted.map(async (w) => {
      try {
        w.now = await api.of(w.place);
        // Sent before, even if the group has already answered it.
        w.there = w.now.changeRequests.some((r) => r.id === w.request.id);
      } catch (e) {
        w.why = reasonOf(e);
      }
    }),
  );
  if (wanted.some((w) => w.now && !w.there && stampOf(w.now) !== stampOf(w.changes))) {
    return { kind: "moved", now: Object.fromEntries(wanted.flatMap((w) => (w.now ? [[w.place, w.now]] : []))) };
  }
  let stopped = wanted.find((w) => w.why && !isRefusal(w.why))?.why;
  for (const w of wanted) {
    if (w.there || w.why || stopped) continue;
    try {
      await api.send(w.place, w.request);
      w.there = true;
    } catch (e) {
      w.why = reasonOf(e);
      if (!isRefusal(w.why)) stopped = w.why;
    }
  }
  const left = wanted.filter((w) => !w.there);
  const arrived = wanted.filter((w) => w.there).map(({ place, name, request }): Arrived => ({ place, name, requestId: request.id }));
  if (left.length === 0) return { kind: "sent", arrived };
  return { kind: "failed", why: stopped ?? left[0]!.why ?? "server", arrived, left: left.map((w) => w.name) };
}
