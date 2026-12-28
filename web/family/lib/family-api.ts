import { APP_VERSION, APP_VERSION_HEADER } from "./app-version";
import { FAKE_DATA } from "./config";
import { fakeRequest } from "./fake/client";
import { request } from "./http";
import { orSignIn } from "./session-over";

/** Every /v1/family call says the app's version (only that), to the real API and to the fake server alike. */
const APP = { [APP_VERSION_HEADER]: APP_VERSION };

export type Method = "GET" | "POST";
export type Call = <T>(method: Method, path: string, body?: unknown) => Promise<T>;

const real: Call = (method, path, body) => orSignIn(() => request(method, path, body, APP));
const fake: Call = (method, path, body) => fakeRequest(method, path, body, APP);

/** For operations already in the contract: the real API, or the fake server in local builds. */
export const familyApi: Call = FAKE_DATA ? fake : real;
