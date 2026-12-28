import { ApiError } from "../http";
import { childrenApi } from "./client";
import type { Child } from "./types";

/** One of the account's children: the name, the section and what the account can do. Any other is as if it did not exist. */
export async function childOf(memberId: string): Promise<Child> {
  const child = (await childrenApi.list()).find((c) => c.id === memberId);
  if (!child) throw new ApiError("not-found", 404);
  return child;
}
