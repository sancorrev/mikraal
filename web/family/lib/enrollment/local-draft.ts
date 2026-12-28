import type { GroupPublicProfile } from "../groups/types";
import type { EnrollmentDraft } from "./types";

/**
 * The application being filled in, kept on this device so it can be resumed where it was left (package 04).
 * Only in IndexedDB, never in localStorage or the address. It holds no health data. It is erased when the
 * application is sent and when the session is closed; if the session expires it stays, for the same account only.
 */
export interface LocalDraft {
  /** Id of the account filling it in: on a shared device, nobody else sees it. */
  owner: string;
  draft: EnrollmentDraft;
  /** The group's public profile, to work out the section without asking again. */
  group: Pick<GroupPublicProfile, "id" | "name" | "roundName" | "sections">;
  /** Path of the last step visited, to resume there. */
  step: string;
  /** «Tiene hermanos en el grupo», even before the text is written. */
  siblings: boolean;
}

const DB = "mikraal";
const STORE = "drafts";
const KEY = "enrollment";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const localDraft = {
  /** The draft of this account. Somebody else's, left when their session expired, is erased instead. */
  read: async (owner: string) => {
    const found = await run<LocalDraft | undefined>("readonly", (s) => s.get(KEY));
    if (!found || found.owner === owner) return found;
    await localDraft.clear();
    return undefined;
  },
  write: (draft: LocalDraft) => run<IDBValidKey>("readwrite", (s) => s.put(draft, KEY)).then(() => undefined),
  clear: () => run<undefined>("readwrite", (s) => s.delete(KEY)),
};

/** Erases every draft on this device: on sending and on closing the session. Never fails loudly. */
export async function clearDrafts() {
  if (typeof indexedDB === "undefined") return;
  try {
    await localDraft.clear();
  } catch {
    // Nothing stored or storage unavailable: nothing to erase.
  }
}
