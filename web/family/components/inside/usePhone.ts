"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { phone } from "@/lib/notifications";
import type { PhoneState } from "@/lib/notifications/types";
import { useInside } from "./InsideProvider";

/** Whether this phone gets the account's notifications, looked at again when the person comes back from its settings. */
export function usePhone() {
  const { account } = useInside();
  const [state, setState] = useState<PhoneState>();
  const [turning, setTurning] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const busy = useRef(false);
  const look = useCallback(() => phone.state(account.id).catch(() => "unsupported" as const).then(setState), [account.id]);
  useEffect(() => {
    void look();
    const visible = () => document.visibilityState === "visible" && !busy.current && void look();
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [look]);
  /** Only from a press: the browser asks. Gives the state it was left in, if it could be done. */
  const turnOn = async () => {
    if (busy.current) return;
    busy.current = true;
    setTurning(true);
    setError(undefined);
    let left: PhoneState | undefined;
    try {
      left = await phone.turnOn(account.id);
      setState(left);
    } catch (e) {
      setError(e instanceof ApiError && e.status !== 400 ? errorMessage(e) : "notifications.activateFailed");
    }
    setTurning(false);
    busy.current = false;
    return left;
  };
  return { state, turnOn, turning, error };
}
