import createClient, { type Client } from "openapi-fetch";
import type { components, paths } from "./generated/schema";
import type { Send } from "./transport";

/** Only what this web may call: the kraal operations and those common to both (account, session, files). */
export type KraalApi = Client<paths>;
export type Schemas = components["schemas"];

/** The typed client of `contracts/generated/kraal.yaml`. */
export function createKraalApi(send: Send, baseUrl = ""): KraalApi {
  return createClient<paths>({
    baseUrl,
    fetch: send,
    credentials: "same-origin",
    // The answers have personal data: they never stay in the browser's cache.
    cache: "no-store",
  });
}

/** The body of an answer. The transport has already thrown if it did not go well. */
export async function body<T>(call: Promise<{ data?: T }>): Promise<T> {
  return (await call).data as T;
}
