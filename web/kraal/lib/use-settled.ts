"use client";

import { useEffect, useState } from "react";

/** What is waited after the last key, not to ask the server for each letter. */
const PAUSE = 400;

/** The same text, once nobody has touched it for a moment. */
export function useSettled<T extends string | undefined>(written: T): T {
  const [settled, setSettled] = useState(written);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(written), PAUSE);
    return () => clearTimeout(timer);
  }, [written]);
  return settled;
}
