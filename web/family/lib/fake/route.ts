import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { APP_VERSION_FORM, APP_VERSION_HEADER } from "../app-version";
import { LOCALE_COOKIE } from "../locale";
import { FAKE_DATA } from "../config";
import { parseScenario, SCENARIO_COOKIE } from "./scenario";
import { Problem } from "./server";

export const SESSION_COOKIE = "mikraal-sesion-simulada";

const problem = (status: number, code: string) =>
  NextResponse.json({ type: "about:blank", status, code }, { status, headers: { "Content-Type": "application/problem+json" } });

/**
 * Runs a fake operation with the session of the HttpOnly cookie. Without fake data it does not exist (404).
 * Never logs requests or answers.
 */
export async function fake(
  request: Request,
  /** Without a session cookie, a GET runs with no session: just reading never starts one. */
  run: (sessionId: string | undefined, body: Record<string, unknown>) => unknown | Promise<unknown>,
  options: { setLocale?: (result: unknown) => string | undefined; endSession?: boolean } = {},
) {
  if (!FAKE_DATA) return problem(404, "not-found");
  // As the backend: every /v1/family call says the app's version, before anything else (even the session).
  const version = request.headers.get(APP_VERSION_HEADER)?.trim();
  if (new URL(request.url).pathname.startsWith("/fake/v1/family") && !(version && APP_VERSION_FORM.test(version))) {
    return problem(400, "app-version-required");
  }
  const jar = await cookies();
  const scenario = parseScenario(jar.get(SCENARIO_COOKIE)?.value);
  await new Promise((r) => setTimeout(r, scenario === "lento" ? 2500 : 250));
  if (scenario === "error") return problem(500, "internal");

  let sessionId = jar.get(SESSION_COOKIE)?.value;
  const isNew = !sessionId && request.method !== "GET";
  if (isNew) sessionId = randomUUID();
  let body: Record<string, unknown> = {};
  if (request.method !== "GET") {
    try {
      const parsed: unknown = await request.json();
      if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
    } catch {
      // No body.
    }
  }
  const secure = new URL(request.url).protocol === "https:";
  const keepSession = (response: NextResponse) => {
    response.headers.set("Cache-Control", "no-store");
    if (options.endSession) response.cookies.delete(SESSION_COOKIE);
    else if (isNew && sessionId) response.cookies.set(SESSION_COOKIE, sessionId, { httpOnly: true, sameSite: "lax", secure, path: "/" });
    return response;
  };
  try {
    const result = await run(sessionId, body);
    // A file, not JSON: as it is.
    if (result instanceof Response) return result;
    const response = result === undefined ? new NextResponse(null, { status: 204 }) : NextResponse.json(result);
    const locale = options.setLocale?.(result);
    if (locale) response.cookies.set(LOCALE_COOKIE, locale, { sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 400 });
    return keepSession(response);
  } catch (error) {
    // A failed attempt also counts for the session: the attempt limit depends on it.
    if (error instanceof Problem) return keepSession(problem(error.status, error.code));
    return problem(500, "internal");
  }
}
