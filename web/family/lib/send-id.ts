import { uuidv7 } from "./uuid";

/**
 * The id of something to send, that only changes if what is sent changes: pressing again after a lost answer sends the
 * same one, and the server keeps a single request. It lives in memory, as what it is compared with.
 */
export class SendId {
  private last?: { id: string; content: string };

  of(content: unknown): string {
    const now = JSON.stringify(content);
    if (this.last?.content !== now) this.last = { id: uuidv7(), content: now };
    return this.last.id;
  }

  clear() {
    this.last = undefined;
  }
}
