import type { Send } from "../api/transport";
import { parseScenario, readCookie, SCENARIO_COOKIE } from "./simulation";

/** Where the fake server lives: in this same Next app, and only in builds with fake data. */
export const FAKE_SERVER = "/fake";

/** Being offline is simulated in the browser, as it happens: the request does not leave. */
export const fakeSend =
  (send: Send): Send =>
  (request) =>
    parseScenario(readCookie(document.cookie, SCENARIO_COOKIE)) === "offline"
      ? Promise.reject(new TypeError("Simulated: no connection"))
      : send(request);
