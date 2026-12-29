import { ApiError } from "../http";
import { uuidv7 } from "../uuid";
import type { Browser, Devices, PhoneState } from "./types";

/** What is kept of this installation: its id for the server, and a digest that tells whose it is without saying who. */
interface Kept {
  id: string;
  owner: string;
}
export interface Shelf {
  get(): string | null;
  set(value: string | null): void;
}

const digest = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * This phone's notifications. They belong to the account that turned them on here: with another one, the phone stops
 * getting the previous person's and is as if nobody had turned them on.
 */
export function phoneWith(browser: Browser, devices: Devices, shelf: Shelf) {
  const kept = (): Kept | undefined => {
    try {
      const found = JSON.parse(shelf.get() ?? "null") as Partial<Kept> | null;
      return found?.id && found.owner ? { id: found.id, owner: found.owner } : undefined;
    } catch {
      return undefined;
    }
  };
  const ownerOf = (id: string, accountId: string) => digest(`${id}:${accountId}`);
  const mine = async (accountId: string) => {
    const found = kept();
    return found && found.owner === (await ownerOf(found.id, accountId)) ? found : undefined;
  };
  const forget = async () => {
    shelf.set(null);
    await browser.unsubscribe().catch(() => undefined);
  };

  const state = async (accountId: string): Promise<PhoneState> => {
    const permission = await browser.look();
    if (permission !== "allowed") return permission;
    return (await mine(accountId)) ? "on" : "off";
  };

  return {
    state,
    /** From a press of the person: asks the browser, which is the first thing done, and registers the phone. */
    turnOn: async (accountId: string): Promise<PhoneState> => {
      const permission = await browser.ask();
      if (permission !== "allowed") return permission;
      const id = (await mine(accountId))?.id ?? uuidv7();
      try {
        await devices.register(id, await browser.subscribe());
      } catch (e) {
        // Nothing is left halfway: the phone is not on, and it says so.
        await forget();
        throw e;
      }
      shelf.set(JSON.stringify({ id, owner: await ownerOf(id, accountId) }));
      return "on";
    },
    /** Each time the app opens: the server forgets a phone it does not hear from. It never asks the person anything. */
    renew: async (accountId: string): Promise<void> => {
      const found = kept();
      if (!found) return;
      const own = await mine(accountId);
      if (!own) return forget();
      if ((await browser.look()) !== "allowed") {
        // The permission was taken away in the phone's settings.
        await devices.remove(own.id);
        return forget();
      }
      try {
        await devices.register(own.id, await browser.subscribe());
      } catch (e) {
        // The server does not take this one: it is not on. Any other failure is for the next time.
        if (e instanceof ApiError && e.status === 400) await forget();
      }
    },
    /** Before closing the session, which this needs. Without an answer, it is closed all the same. */
    leave: async (): Promise<void> => {
      const found = kept();
      if (found) await devices.remove(found.id).catch(() => undefined);
    },
    /** Once it is closed: this browser gets nothing else, whatever the server knew. */
    forget,
  };
}
export type Phone = ReturnType<typeof phoneWith>;
