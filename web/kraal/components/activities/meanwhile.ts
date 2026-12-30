import { asApiError } from "@/lib/api/errors";
import { errorKey, type MessageKey, type Translate } from "@/lib/i18n";
import { Overtaken } from "@/lib/requests/overtaken";

/** What the server refuses because the activity, or somebody's place in it, is no longer as it is on screen. */
const TEXTS: Readonly<Record<string, MessageKey | undefined>> = {
  "activity-changed": "activities.meanwhile.changed",
  "activity-cancelled": "activities.meanwhile.cancelled",
  "activity-signup-not-open": "activities.meanwhile.signup",
  "activity-finished": "errors.activity-finished",
  "activity-full": "errors.activity-full",
  "already-signed-up": "errors.already-signed-up",
};

/** Does something with an activity. If it has changed meanwhile, that is said, and how it is now is read again. */
export async function meanwhile(t: Translate, act: () => Promise<unknown>, texts: Partial<typeof TEXTS> = {}): Promise<void> {
  try {
    await act();
  } catch (error) {
    const text = { ...TEXTS, ...texts }[asApiError(error).code];
    if (!text) throw error;
    throw new Overtaken(t(text));
  }
}

/** Why something could not be done, when it is not asked in a dialog. */
export const reasonOf = (t: Translate, problem: unknown) => (problem instanceof Overtaken ? problem.what : t(errorKey(problem)));
