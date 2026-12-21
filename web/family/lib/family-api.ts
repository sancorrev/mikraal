import { FAKE_DATA } from "./config";
import { fakeRequest } from "./fake/client";
import { request } from "./http";

/**
 * `Mikraal-App` is required on every /v1/family call. The contract only accepts `android/…` and `ios/…`;
 * the PWA says `web/…` and the backend will refuse it until the contract admits it (see docs/progreso-app.md).
 */
const APP = { "Mikraal-App": `web/${process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0"}` };

export type Method = "GET" | "POST";
export type Call = <T>(method: Method, path: string, body?: unknown) => Promise<T>;

const real: Call = (method, path, body) => request(method, path, body, APP);
const fake: Call = (method, path, body) => fakeRequest(method, path, body);

/** For operations already in the contract: the real API, or the fake server in local builds. */
export const familyApi: Call = FAKE_DATA ? fake : real;
