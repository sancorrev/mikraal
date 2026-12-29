"use client";

import { useRef, useState } from "react";
import { dataChangesApi } from "@/lib/data-changes/client";
import { sendChanges, type Outcome, type Target } from "@/lib/data-changes/send";
import { SendId } from "@/lib/send-id";

/** Sending from the screen: one at a time, and the same request keeps its id, so trying again never sends it twice. */
export function useSendingData() {
  const busy = useRef(false);
  const ids = useRef<Record<string, SendId>>({});
  const [sending, setSending] = useState(false);

  /** Nothing if there is one on its way: a double press does nothing. */
  const send = async (targets: readonly Target[]): Promise<Outcome | undefined> => {
    if (busy.current) return undefined;
    busy.current = true;
    setSending(true);
    const outcome = await sendChanges(targets, dataChangesApi, (place) => (ids.current[place] ??= new SendId()));
    busy.current = false;
    setSending(false);
    return outcome;
  };
  return { sending, send };
}
