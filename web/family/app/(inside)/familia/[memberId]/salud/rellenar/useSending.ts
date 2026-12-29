"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useLocale } from "@/components/Locale";
import { healthApi } from "@/lib/health/client";
import type { HealthContent, HealthRecord } from "@/lib/health/types";
import { ApiError } from "@/lib/http";
import { SendId } from "@/lib/send-id";

/** What tells whether somebody else sent or resolved something meanwhile. */
const stampOf = (r: HealthRecord) => [r.pendingChange?.id, r.approved?.reviewedAt, r.lastResolution?.id].join("/");

export type Outcome =
  | { kind: "sent"; requestId: string }
  /** Somebody else changed the record, and nothing was sent. */
  | { kind: "moved"; now: HealthRecord }
  /** The group published another declaration, and nothing was sent. */
  | { kind: "other-text"; now: HealthRecord }
  /** The account can no longer do it. */
  | { kind: "not-able" }
  | { kind: "wrong" }
  | { kind: "failed"; why: MessageKey };

/**
 * Sending a change. The server takes the last one without saying that it replaced another, so the record is read again
 * just before: if it is not the one that was on screen, nothing is sent and the person sees what there is now. Between
 * that reading and the sending there is still an instant that only the server could close (decision S301).
 */
export function useSending(whose: string) {
  const locale = useLocale();
  const busy = useRef(false);
  const ids = useRef(new SendId());
  const [sending, setSending] = useState(false);

  const attempt = async (record: HealthRecord, content: HealthContent): Promise<Outcome> => {
    const { text: _, ...declaration } = record.declaration;
    const id = ids.current.of({ content, sha256: declaration.sha256 });
    try {
      const now = await healthApi.record(whose, locale);
      // The answer was lost, but it had arrived.
      if (now.pendingChange?.id === id || now.lastResolution?.id === id) return { kind: "sent", requestId: id };
      if (stampOf(now) !== stampOf(record)) return { kind: "moved", now };
      if (now.declaration.sha256 !== declaration.sha256) return { kind: "other-text", now };
      await healthApi.send(whose, { id, content, declaration });
      return { kind: "sent", requestId: id };
    } catch (e) {
      const { code, status } = e instanceof ApiError ? e : { code: "", status: 500 };
      if (code === "text-version-outdated" || code === "text-mismatch") {
        return healthApi.record(whose, locale).then((now) => ({ kind: "other-text", now }) as const, () => ({ kind: "failed", why: "health.failed.server" }) as const);
      }
      if (status === 403 || status === 404) return { kind: "not-able" };
      if (status === 400) return { kind: "wrong" };
      return { kind: "failed", why: code === "offline" ? "health.failed.offline" : "health.failed.server" };
    }
  };

  /** Nothing if there is one on its way: a double press does nothing. */
  const send = async (record: HealthRecord, content: HealthContent): Promise<Outcome | undefined> => {
    if (busy.current) return undefined;
    busy.current = true;
    setSending(true);
    const outcome = await attempt(record, content);
    busy.current = false;
    setSending(false);
    return outcome;
  };
  return { sending, send };
}
