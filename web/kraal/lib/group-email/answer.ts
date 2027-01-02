import type { ProviderAnswer } from "./types";

/** What the provider left in the address. Nothing when the person said no, or got here in another way. */
export function answerIn(search: string): ProviderAnswer | undefined {
  const params = new URLSearchParams(search);
  const [state, code] = [params.get("state"), params.get("code")];
  return state && code ? { state, code } : undefined;
}
