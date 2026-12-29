import { APP_VERSION, APP_VERSION_HEADER } from "./app-version";
import { FAKE_DATA } from "./config";
import { fakeRequest, fakeRequestFile } from "./fake/client";
import { request, requestFile } from "./http";
import { orSignIn } from "./session-over";

/** Every /v1/family call says the app's version (only that), to the real API and to the fake server alike. */
const APP = { [APP_VERSION_HEADER]: APP_VERSION };

export type Method = "GET" | "POST" | "PUT" | "DELETE";
export type Call = <T>(method: Method, path: string, body?: unknown, headers?: Record<string, string>) => Promise<T>;
export type FileCall = (path: string) => Promise<Blob>;

const real: Call = (method, path, body, headers) => orSignIn(() => request(method, path, body, { ...headers, ...APP }));
const fake: Call = (method, path, body, headers) => fakeRequest(method, path, body, { ...headers, ...APP });

/** For operations already in the contract: the real API, or the fake server in local builds. */
export const familyApi: Call = FAKE_DATA ? fake : real;

/** The same, for the ones that answer with a file. */
export const familyFile: FileCall = FAKE_DATA ? (path) => fakeRequestFile(path, APP) : (path) => orSignIn(() => requestFile(path, APP));
