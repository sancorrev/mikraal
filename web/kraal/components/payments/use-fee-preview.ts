import { useMemo } from "react";
import { fees } from "@/lib/payments";
import type { FeePreview, FeeTerms } from "@/lib/payments/types";
import type { Resource } from "@/lib/resource";
import { useResource } from "@/lib/use-resource";
import { useSettled } from "@/lib/use-settled";

export interface FeePreviewState {
  /** Whether there is enough written to ask. */
  isAsked: boolean;
  resource: Resource<FeePreview>;
  reload: () => void;
  /** Only while it is of what is written now: an amount that is no longer true is not shown next to its field. */
  current: FeePreview | undefined;
}

interface Answered {
  of: string;
  preview: FeePreview;
}

export function useFeePreview(terms: FeeTerms | undefined): FeePreviewState {
  const written = terms && JSON.stringify(terms);
  const settled = useSettled(written);
  const load = useMemo(() => {
    if (settled === undefined) return undefined;
    return async (signal: AbortSignal): Promise<Answered> => ({ of: settled, preview: await fees.preview(JSON.parse(settled) as FeeTerms, signal) });
  }, [settled]);
  const [answered, reload] = useResource(load);
  const isReady = answered.status === "ready";
  return {
    isAsked: written !== undefined,
    resource: isReady ? { ...answered, data: answered.data.preview } : answered,
    reload,
    current: isReady && answered.data.of === written ? answered.data.preview : undefined,
  };
}
