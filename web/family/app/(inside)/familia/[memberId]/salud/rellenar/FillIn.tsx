"use client";

import { useEffect, useRef, useState } from "react";
import { HealthGate, HealthMissing, useHealthRecord } from "@/components/inside/health/HealthGate";
import { useInside } from "@/components/inside/InsideProvider";
import { useOpener } from "@/components/inside/useOpener";
import { useWayOut, type WayOut } from "@/components/inside/useSteps";
import { afterSending } from "@/lib/notifications/after-sending";
import type { Whose } from "@/lib/whose";
import { Flow } from "./Flow";
import { Sent } from "./Sent";

/** 28 · Filling in the health record the first time, or changing it. What is written lives only here, in memory. */
export function FillInScreen({ place }: { place: string }) {
  const back = `/familia/${place}/salud`;
  return <HealthGate place={place} back={back}>{(whose) => <Filling whose={whose} back={back} />}</HealthGate>;
}

function Filling({ whose, back }: { whose: Whose; back: string }) {
  const out = useWayOut(back);
  const { account } = useInside();
  const opener = useOpener();
  const [sent, setSent] = useState(false);
  if (sent) return <Sent whose={whose} button={opener?.back ?? "health.sent.see"} onSee={() => (opener ? out.go(opener.href) : void afterSending(account.id, `/familia/${whose.place}/salud`, out.go))} />;
  const onSent = (requestId: string) => {
    opener?.sent("health", [{ memberId: whose.id, requestId }]);
    setSent(true);
  };
  return <Loaded whose={whose} back={back} out={out} onSent={onSent} />;
}

function Loaded({ whose, back, out, onSent }: { whose: Whose; back: string; out: WayOut; onSent: (requestId: string) => void }) {
  // It does not change by itself under somebody who is writing: it is compared just before sending.
  const loaded = useHealthRecord(whose, false);
  const notAble = loaded.data?.canSubmit === false;
  const left = useRef(false);
  const { leave } = out;
  useEffect(() => {
    if (!notAble || left.current) return;
    left.current = true;
    leave();
  }, [notAble, leave]);
  if (!loaded.data || notAble) return <HealthMissing whose={whose} back={back} loaded={{ ...loaded, loading: loaded.loading || notAble }} />;
  return <Flow whose={whose} loaded={loaded.data} out={out} onSent={onSent} />;
}
