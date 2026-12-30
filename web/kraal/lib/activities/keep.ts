import { asApiError } from "../api/errors";
import { draftOf, editOf, isSameDraft, newActivityOf, type ActivityDraft } from "./draft";
import type { Activity, ActivityDesk } from "./types";

type Desk = Pick<ActivityDesk, "create" | "edit" | "one">;

/**
 * Saves what is written and says how it is in the server. An answer that was lost changes nothing: a new one is made once,
 * because its id is always the same, and what had already arrived is not taken for somebody else's.
 */
export async function keep(desk: Desk, id: string, draft: ActivityDraft, saved: Activity | undefined): Promise<Activity> {
  const base = saved ?? (await desk.create(newActivityOf(id, draft)));
  if (isSameDraft(draft, draftOf(base))) return base;
  try {
    return await desk.edit(base.id, editOf(base.version, draft));
  } catch (error) {
    if (asApiError(error).code !== "activity-changed") throw error;
    const now = await desk.one(base.id, new AbortController().signal);
    if (isSameDraft(draft, draftOf(now))) return now;
    throw error;
  }
}
