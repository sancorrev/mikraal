import { describe, expect, it, vi } from "vitest";
import { apiAccess } from "@/lib/access/api-source";
import { createIdleClock, IDLE_LIMIT_MS } from "@/lib/access/idle-clock";
import { returnPath } from "@/lib/access/return-path";
import { createSessionWatch, watched } from "@/lib/access/session-watch";
import { createKraalApi } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { createTransport, type Send } from "@/lib/api/transport";
import { proxy } from "@/proxy";
import { NextRequest } from "next/server";

const ok = () => new Response("{}", { status: 200 });
const REQUEST = new Request("https://kraal.example.com/v1/kraal/summary");

describe("the page to come back to", () => {
  it("is the one being looked at, if the contract admits it", () => {
    expect(returnPath("/solicitudes/inscripciones/0193f1a0-0000-7000-8000-000000000001")).toBe(
      "/solicitudes/inscripciones/0193f1a0-0000-7000-8000-000000000001",
    );
  });
  it.each(["/", "/entrando", "//evil.example.com", "/censo?name=lucia", "/Censo", `/${"a".repeat(200)}`])("is not %s", (path) =>
    expect(returnPath(path)).toBeUndefined(),
  );
});

describe("the session", () => {
  const access = (send: Send, go = vi.fn()) => apiAccess(createKraalApi(createTransport({ send }), "https://kraal.example.com"), go);
  it.each([
    [{ stage: "anonymous" }, { isOpen: false, hasEnded: false }],
    [{ stage: "anonymous", ended: true }, { isOpen: false, hasEnded: true }],
    [{ stage: "signed-in", returnTo: "/solicitudes" }, { isOpen: true, hasEnded: false, returnTo: "/solicitudes" }],
    [{ stage: "signup" }, { isOpen: true, hasEnded: false }],
  ])("says %j as it is", async (answer, state) => {
    expect(await access(async () => Response.json(answer)).state()).toEqual(state);
  });
  it("leaves for the provider with the page to come back to", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "es-ES" } });
    const go = vi.fn();
    const send = vi.fn<Send>(async () => Response.json({ authorizationUrl: "https://id.example.com/auth" }));
    await access(send, go).signIn("/solicitudes");
    expect(await send.mock.calls[0]![0].json()).toEqual({ intent: "sign-in", returnTo: "/solicitudes" });
    expect(go).toHaveBeenCalledWith("https://id.example.com/auth");
    vi.unstubAllGlobals();
  });
});

describe("who watches the session", () => {
  const failing = (code: string, status: number): Send => () => Promise.reject(new ApiError(code, status));
  it.each(["unauthenticated", "session-closed"])("hears about %s from any call, and the call still fails", async (code) => {
    const watch = { sessionOver: vi.fn() };
    await expect(watched(failing(code, 401), watch, createIdleClock())(REQUEST)).rejects.toMatchObject({ code });
    expect(watch.sessionOver).toHaveBeenCalledOnce();
  });
  it.each(["second-factor-required", "forbidden", "offline"])("does not take %s for the end of the session", async (code) => {
    const watch = { sessionOver: vi.fn() };
    await expect(watched(failing(code, 403), watch, createIdleClock())(REQUEST)).rejects.toMatchObject({ code });
    expect(watch.sessionOver).not.toHaveBeenCalled();
  });
  it("tells the other tabs only the word, and hears theirs", () => {
    let hear = (_: { data: unknown }) => {};
    const tabs = { postMessage: vi.fn(), addEventListener: (_: string, listener: unknown) => void (hear = listener as typeof hear) };
    const watch = createSessionWatch(tabs);
    const listener = vi.fn();
    const stop = watch.subscribe(listener);
    watch.sessionOver();
    expect(tabs.postMessage).toHaveBeenCalledWith("over");
    hear({ data: "group-changed" });
    hear({ data: { anything: "else" } });
    expect(listener.mock.calls).toEqual([["over"], ["group-changed"]]);
    stop();
    watch.sessionOver();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("time without use", () => {
  it("is counted from the last answer, never from a question that was not made", async () => {
    let now = 0;
    const clock = createIdleClock(IDLE_LIMIT_MS, () => now);
    now = IDLE_LIMIT_MS - 1;
    expect(clock.left()).toBe(1);
    await watched(async () => ok(), { sessionOver: vi.fn() }, clock)(REQUEST);
    expect(clock.left()).toBe(IDLE_LIMIT_MS);
    now += IDLE_LIMIT_MS;
    expect(clock.left()).toBeLessThanOrEqual(0);
  });
});

describe("the API on this same domain", () => {
  const asked = new NextRequest("http://localhost:3001/v1/kraal/summary?a=b", { headers: { host: "localhost:3001", cookie: "session=opaque" } });
  it("forwards everything and says which web it is", () => {
    vi.stubEnv("MIKRAAL_API_URL", "http://backend:8080");
    const headers = proxy(asked).headers;
    expect(headers.get("x-middleware-rewrite")).toBe("http://backend:8080/v1/kraal/summary?a=b");
    expect(headers.get("x-middleware-request-x-forwarded-host")).toBe("localhost:3001");
    vi.unstubAllEnvs();
  });
  it("without the backend's address says it is unavailable, and nothing is cached", async () => {
    vi.stubEnv("MIKRAAL_API_URL", "");
    const response = proxy(asked);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "unavailable" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    vi.unstubAllEnvs();
  });
});
