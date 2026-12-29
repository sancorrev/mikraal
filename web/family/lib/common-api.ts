import { FAKE_DATA } from "./config";
import { fakeRequest } from "./fake/client";
import { request } from "./http";
import { orSignIn } from "./session-over";

export type CommonCall = <T>(method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: unknown) => Promise<T>;

/** The operations of account and session shared with the kraal's web: the real API, or the fake server in local builds. */
export const commonApi: CommonCall = FAKE_DATA
  ? (method, path, body) => fakeRequest(method, path, body)
  : (method, path, body) => orSignIn(() => request(method, path, body));
