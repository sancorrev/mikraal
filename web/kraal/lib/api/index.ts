import { createIdleClock } from "../access/idle-clock";
import { createSessionWatch, watched } from "../access/session-watch";
import { FAKE_DATA } from "../config";
import { FAKE_SERVER, fakeSend } from "../fake/send";
import { createKraalApi, type KraalApi } from "./client";
import { createTransport, type Send } from "./transport";

const send: Send = (request) => fetch(request);

/** One for the page: the frame listens to it. On the server there is nobody to tell. */
export const sessionWatch = createSessionWatch(
  typeof window === "undefined" ? undefined : new BroadcastChannel("mikraal-kraal-session"),
);
export const idleClock = createIdleClock();

/** Where this build finds the API: its own domain, or the fake server in local builds. */
const base = FAKE_DATA ? FAKE_SERVER : "";
const transport = watched(createTransport({ send: FAKE_DATA ? fakeSend(send) : send }), sessionWatch, idleClock);

/** The API of this build: the real one, or the fake server in local builds. */
export const api: KraalApi = createKraalApi(transport, base);

/**
 * Opens a file with the short-lived link the API gives. Only the path of the link is used: the file comes through this
 * same domain, as everything else, so no other origin has to be allowed. The link is the credential: no cookie goes.
 */
export async function openLink(link: string, signal?: AbortSignal): Promise<Blob> {
  const { pathname, search } = new URL(link);
  const address = new URL(base + pathname + search, location.origin);
  const response = await transport(new Request(address, { signal, credentials: "omit", cache: "no-store" }));
  return response.blob();
}
