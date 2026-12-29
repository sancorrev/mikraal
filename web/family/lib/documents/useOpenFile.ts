"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { errorMessage } from "../errors";
import { ApiError } from "../http";
import { openFile, type LinkOf } from "./open";

/** Opening one file at a time, and what happened with it. `linkOf`, who gives its address. */
export function useOpenFile(linkOf?: LinkOf) {
  const busy = useRef(false);
  const [opening, setOpening] = useState<string>();
  const [error, setError] = useState<MessageKey>();
  const [blocked, setBlocked] = useState<string>();
  const open = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    setOpening(id);
    setError(undefined);
    setBlocked(undefined);
    try {
      setBlocked(await openFile(id, linkOf));
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "document.fileGone" : errorMessage(e));
    }
    setOpening(undefined);
    busy.current = false;
  };
  return { open, opening, error, blocked, opened: () => setBlocked(undefined) };
}
