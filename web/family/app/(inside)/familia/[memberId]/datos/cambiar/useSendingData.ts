"use client";

import { useRef, useState } from "react";
import { dataChangesApi } from "@/lib/data-changes/client";
import { openRequest, requestOf, stampOf } from "@/lib/data-changes/request";
import type { DataChanges, MemberData } from "@/lib/data-changes/types";
import { ApiError } from "@/lib/http";
import { SendId } from "@/lib/send-id";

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

export type Outcome =
  | { kind: "sent" }
  /** Somebody else asked for something, or the group answered: nothing of theirs was sent. */
  | { kind: "moved"; now: Record<string, DataChanges> }
  | { kind: "not-able" }
  | { kind: "wrong" }
  /** Some may have arrived already. Trying again only sends the rest. */
  | { kind: "failed"; offline: boolean; arrived: string[]; left: string[] };

/**
 * Sends the changes of one or several people: a request each, as the contract asks. All are read again first, and if
 * anything is not as it was on screen nothing is sent, because a request takes the place of the open one without saying so
 * (decision S301).
 */
export function useSendingData() {
  const busy = useRef(false);
  const ids = useRef<Record<string, SendId>>({});
  const [sending, setSending] = useState(false);

  const attempt = async (targets: readonly Target[]): Promise<Outcome> => {
    const arrived: string[] = [];
    const wanted = targets.flatMap((target) => {
      const request = requestOf(target.changes, target.written);
      return request ? [{ ...target, request: { ...request, id: (ids.current[target.place] ??= new SendId()).of(request) } }] : [];
    });
    try {
      const now = await Promise.all(wanted.map((w) => dataChangesApi.of(w.place)));
      const there = (i: number) => openRequest(now[i]!)?.id === wanted[i]!.request.id;
      if (wanted.some((w, i) => !there(i) && stampOf(now[i]!) !== stampOf(w.changes))) {
        return { kind: "moved", now: Object.fromEntries(wanted.map((w, i) => [w.place, now[i]!])) };
      }
      for (const [i, { place, name, request }] of wanted.entries()) {
        if (!there(i)) await dataChangesApi.send(place, request);
        arrived.push(name);
      }
      return { kind: "sent" };
    } catch (e) {
      const { code, status } = e instanceof ApiError ? e : { code: "", status: 500 };
      if (status === 403 || status === 404) return { kind: "not-able" };
      if (status === 400) return { kind: "wrong" };
      return { kind: "failed", offline: code === "offline", arrived, left: wanted.map((w) => w.name).filter((n) => !arrived.includes(n)) };
    }
  };

  /** Nothing if there is one on its way: a double press does nothing. */
  const send = async (targets: readonly Target[]) => {
    if (busy.current) return undefined;
    busy.current = true;
    setSending(true);
    const outcome = await attempt(targets);
    busy.current = false;
    setSending(false);
    return outcome;
  };
  return { sending, send };
}
