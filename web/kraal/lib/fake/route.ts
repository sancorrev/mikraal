import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FAKE_DATA } from "../config";
import { answeredAt, DAY_COOKIE, parseDay } from "./clock";
import { FakeProblem, type FakeAnswer } from "./operation";
import { answer } from "./server";
import { parsePersona, parseScenario, PERSONA_COOKIE, SCENARIO_COOKIE } from "./simulation";
import { FAKE_SERVER } from "./send";
import { worldOf } from "./world";

const NO_STORE = { "Cache-Control": "no-store" };
/** Which world is this browser's. No script needs it, so none can read it, like the real session. */
const WORLD_COOKIE = "mikraal-kraal-world";

const problem = ({ status, code, details }: FakeProblem) =>
  NextResponse.json({ status, code, ...details }, { status, headers: { ...NO_STORE, "Content-Type": "application/problem+json" } });

function respond({ status = 200, body, bytes, type }: FakeAnswer): NextResponse {
  if (bytes) return new NextResponse(bytes, { headers: { ...NO_STORE, "Content-Type": type ?? "application/octet-stream" } });
  if (body === undefined) return new NextResponse(null, { status, headers: NO_STORE });
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** A file that is sent is read and dropped. */
const sentJson = async (request: Request): Promise<unknown> => {
  if (!request.headers.get("content-type")?.includes("json")) {
    await request.arrayBuffer();
    return {};
  }
  const text = await request.text();
  return text ? JSON.parse(text) : {};
};

/** The whole fake server. Without fake data it does not exist (404). Never logs requests or answers. */
export async function fakeRoute(request: Request): Promise<NextResponse> {
  if (!FAKE_DATA) return problem(new FakeProblem(404, "not-found"));
  const jar = await cookies();
  const scenario = parseScenario(jar.get(SCENARIO_COOKIE)?.value);
  const worldId = jar.get(WORLD_COOKIE)?.value ?? crypto.randomUUID();
  await new Promise((resolve) => setTimeout(resolve, scenario === "slow" ? 2500 : 150));
  const { pathname, searchParams, protocol } = new URL(request.url);
  let response: NextResponse;
  try {
    const body = await sentJson(request);
    const given = answeredAt(parseDay(jar.get(DAY_COOKIE)?.value), () =>
      answer(request.method, pathname.slice(FAKE_SERVER.length), {
        persona: parsePersona(jar.get(PERSONA_COOKIE)?.value),
        scenario,
        world: worldOf(worldId),
        query: searchParams,
        body,
        origin: `${protocol}//${request.headers.get("host")}`,
      }),
    );
    response = respond(given);
    // The simulator reads this one, so it is not hidden.
    if (given.scenario) response.cookies.set(SCENARIO_COOKIE, given.scenario, { path: "/", sameSite: "lax" });
  } catch (error) {
    if (!(error instanceof FakeProblem)) throw error;
    response = problem(error);
  }
  response.cookies.set(WORLD_COOKIE, worldId, { path: "/", sameSite: "lax", httpOnly: true });
  return response;
}
