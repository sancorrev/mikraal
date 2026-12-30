import { useMemo } from "react";
import { activities } from "@/lib/activities";
import type { AuthorizationPreview, Unsaved } from "@/lib/activities/types";
import type { Resource } from "@/lib/resource";
import { useResource } from "@/lib/use-resource";
import { useSettled } from "@/lib/use-settled";

/** What the families would sign with what is being written, as the server writes it. Without anything to read, it waits. */
export function useAuthorization(unsaved: Unsaved | undefined): [Resource<AuthorizationPreview>, reload: () => void] {
  const settled = useSettled(unsaved && JSON.stringify(unsaved));
  const load = useMemo(() => {
    if (settled === undefined) return undefined;
    return (signal: AbortSignal) => activities.preview(JSON.parse(settled) as Unsaved, signal);
  }, [settled]);
  return useResource(load);
}
