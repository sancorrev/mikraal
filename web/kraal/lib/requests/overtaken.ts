import { asApiError } from "../api/errors";

/** What the server answers when somebody else, of the kraal or of the family, got there first. */
const CODES: ReadonlySet<string> = new Set([
  "enrollment-already-decided",
  "transition-not-allowed",
  "change-request-already-resolved",
  "update-period-closed",
  "document-type-archived",
]);

/** Somebody got there first. `what` says how it is now, in the person's language, to be shown as it is. */
export class Overtaken extends Error {
  constructor(readonly what: string) {
    super("overtaken");
    this.name = "Overtaken";
  }
}

/** Decides something. If somebody got there first, it asks how it has ended up, to say that and not a general error. */
export async function decide(act: () => Promise<unknown>, whatHappened: () => Promise<string>): Promise<void> {
  try {
    await act();
  } catch (error) {
    if (!CODES.has(asApiError(error).code)) throw error;
    throw new Overtaken(await whatHappened());
  }
}
