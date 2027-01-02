import { asApiError } from "../api/errors";
import { draftOf, editOf, isSameDraft, newAnnouncementOf, type AnnouncementDraft } from "./draft";
import type { Announcement, Board } from "./types";

type Desk = Pick<Board, "create" | "edit" | "one">;

/**
 * Saves what is written and says how it is in the server. An answer that was lost changes nothing: a new one is made
 * once, because its id is always the same, and what had already arrived is not taken for somebody else's.
 */
export async function keep(desk: Desk, id: string, draft: AnnouncementDraft, saved: Announcement | undefined): Promise<Announcement> {
  const current = async () => (await desk.one(saved?.id ?? id, new AbortController().signal)).announcement;
  const made = () =>
    desk.create(newAnnouncementOf(id, draft)).catch((error: unknown) => {
      // The first time did arrive, and it has been written more since.
      if (asApiError(error).code !== "conflict") throw error;
      return current();
    });
  const base = saved ?? (await made());
  if (isSameDraft(draft, draftOf(base))) return base;
  try {
    return await desk.edit(base.id, editOf(base.version, draft));
  } catch (error) {
    if (asApiError(error).code !== "announcement-changed") throw error;
    const now = await current();
    if (isSameDraft(draft, draftOf(now))) return now;
    throw error;
  }
}
