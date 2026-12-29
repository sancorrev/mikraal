import { childrenApi } from "./children/client";
import type { Child, Right } from "./children/types";
import { ApiError } from "./http";
import { ownRecordApi } from "./me/client";
import { ME, type MyRecord } from "./me/types";

/** Whose documents they are: a child of the account, or the account's own record. */
export interface Whose extends Pick<Child, "id" | "name" | "section" | "myRights"> {
  /** How the addresses of the app name them: the child's id, or `ME`. */
  place: string;
  isMe: boolean;
}

const EVERYTHING: Right[] = ["view", "documents", "sign", "pay", "notices"];

export const whoseMine = ({ id, name, section }: MyRecord): Whose => ({ id, name, section, myRights: EVERYTHING, place: ME, isMe: true });

/** One of the people the account manages. Any other is as if it did not exist. */
export async function whoseOf(place: string): Promise<Whose> {
  if (place === ME) {
    const record = await ownRecordApi.view();
    if (!record) throw new ApiError("not-found", 404);
    return whoseMine(record);
  }
  const child = (await childrenApi.list()).children.find((c) => c.id === place);
  if (!child) throw new ApiError("not-found", 404);
  return { ...child, place, isMe: false };
}
