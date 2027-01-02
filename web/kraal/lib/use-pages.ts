import { useCallback, useState } from "react";
import type { Resource } from "./resource";
import { useAction, type Action } from "./use-action";
import { useResource } from "./use-resource";

interface PageOf {
  hasMore: boolean;
}
/** `load` has to be stable. `before` is the id of the last one there is; the first page goes without it. */
export type LoadPage<Page extends PageOf> = (before: string | undefined, signal: AbortSignal) => Promise<Page>;

export interface Pages<Page, Row> {
  /** The first one. */
  resource: Resource<Page>;
  rows: readonly Row[];
  hasMore: boolean;
  more: Action<[]>;
  reload: () => void;
}

/** A list that comes a page after another. When the first one is loaded again, the rest are no longer what followed. */
export function usePages<Page extends PageOf, Row extends { id: string }>(load: LoadPage<Page>, rowsOf: (page: Page) => readonly Row[]): Pages<Page, Row> {
  const [resource, reload] = useResource(useCallback((signal: AbortSignal) => load(undefined, signal), [load]));
  const [next, setNext] = useState<{ after: Page; rows: readonly Row[]; hasMore: boolean }>();
  const first = resource.status === "ready" ? resource.data : undefined;
  const following = next && next.after === first ? next : undefined;
  const rows = first ? [...rowsOf(first), ...(following?.rows ?? [])] : [];
  const more = useAction(async () => {
    const last = rows.at(-1);
    if (!first || !last) return;
    const page = await load(last.id, new AbortController().signal);
    setNext({ after: first, rows: [...(following?.rows ?? []), ...rowsOf(page)], hasMore: page.hasMore });
  });
  return { resource, rows, hasMore: following?.hasMore ?? first?.hasMore ?? false, more, reload };
}
