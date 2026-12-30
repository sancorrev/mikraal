import { useEffect, useMemo, useState } from "react";
import { activities } from "@/lib/activities";
import type { AuthorizationPreview, Unsaved } from "@/lib/activities/types";
import type { Resource } from "@/lib/resource";
import { useResource } from "@/lib/use-resource";

/** What is waited after the last key, not to ask for each letter. */
const PAUSE = 400;

/** What the families would sign with what is being written, as the server writes it. Without anything to read, it waits. */
export function useAuthorization(unsaved: Unsaved | undefined): [Resource<AuthorizationPreview>, reload: () => void] {
  const written = unsaved && JSON.stringify(unsaved);
  const [settled, setSettled] = useState(written);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(written), PAUSE);
    return () => clearTimeout(timer);
  }, [written]);
  const load = useMemo(() => {
    if (settled === undefined) return undefined;
    return (signal: AbortSignal) => activities.preview(JSON.parse(settled) as Unsaved, signal);
  }, [settled]);
  return useResource(load);
}
