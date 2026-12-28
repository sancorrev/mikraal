import { NextResponse, type NextRequest } from "next/server";
import { FAKE_DATA } from "./lib/config";

/**
 * The API on the app's own domain, so the session cookie travels to it. It only forwards: the session and the tokens are
 * the backend's, and nothing is read or kept here. The backend's address is read when running, not when building, so the
 * same build works everywhere.
 */
export function proxy(request: NextRequest) {
  if (FAKE_DATA) return NextResponse.next();
  const api = process.env.MIKRAAL_API_URL;
  if (!api) {
    return NextResponse.json(
      { type: "about:blank", title: "Service Unavailable", status: 503, code: "unavailable" },
      { status: 503, headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.rewrite(new URL(request.nextUrl.pathname + request.nextUrl.search, api));
}

export const config = { matcher: "/v1/:path*" };
