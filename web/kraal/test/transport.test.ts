import { afterEach, describe, expect, it, vi } from "vitest";
import { asApiError } from "@/lib/api/errors";
import { createTransport, type Send } from "@/lib/api/transport";

const URL_ = "https://kraal.example.com/v1/kraal/members";
const ok = () => new Response("{}", { status: 200 });
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), { status, headers: { "Content-Type": "application/problem+json" } });

/** Answers in order; the last one repeats. */
function scripted(...answers: (() => Response | Promise<Response>)[]) {
  let call = 0;
  return vi.fn<Send>(async () => (answers[call++] ?? answers.at(-1)!)());
}
const transport = (send: Send, isOnline = () => true) =>
  createTransport({ send, isOnline, wait: () => Promise.resolve(), timeoutMs: 20 });
const failure = (call: Promise<unknown>) =>
  call.then(() => expect.unreachable("it should have failed"), (error: unknown) => asApiError(error));
const lost = () => Promise.reject<Response>(new TypeError("Failed to fetch"));

describe("transport", () => {
  afterEach(() => vi.restoreAllMocks());

  it("repeats a read after a failure that passes, three attempts at most", async () => {
    const recovers = scripted(() => problem(503, "unavailable"), lost, ok);
    expect((await transport(recovers)(new Request(URL_))).ok).toBe(true);
    const never = scripted(() => problem(503, "unavailable"));
    expect(await failure(transport(never)(new Request(URL_)))).toMatchObject({ code: "unavailable", status: 503 });
    expect(never).toHaveBeenCalledTimes(3);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("never repeats a %s: it may have been done", async (method) => {
    const send = scripted(lost);
    expect((await failure(transport(send)(new Request(URL_, { method })))).code).toBe("offline");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([
    "members/0193/health",
    "health-change-requests/0193",
    "files/0193/link",
    "signatures/0193/copy",
  ])("never repeats reading %s: each opening is recorded", async (path) => {
    const send = scripted(() => problem(503, "unavailable"));
    await failure(transport(send)(new Request(`https://kraal.example.com/v1/kraal/${path}`)));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not repeat an error that will not pass", async () => {
    const send = scripted(() => problem(403, "second-factor-required"));
    expect(await failure(transport(send)(new Request(URL_)))).toMatchObject({ code: "second-factor-required", status: 403 });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps the general code when the answer is not a problem document", async () => {
    const send = scripted(() => new Response("<h1>Bad gateway</h1>", { status: 500 }));
    expect(await failure(transport(send)(new Request(URL_)))).toMatchObject({ code: "unknown", status: 500 });
  });

  it("does not even try without a connection", async () => {
    const send = scripted(ok);
    expect((await failure(transport(send, () => false)(new Request(URL_)))).code).toBe("offline");
    expect(send).not.toHaveBeenCalled();
  });

  it("gives up when the answer takes too long", async () => {
    const send: Send = (request) =>
      new Promise((_, reject) => request.signal.addEventListener("abort", () => reject(request.signal.reason)));
    expect((await failure(transport(send)(new Request(URL_, { method: "POST" })))).code).toBe("timeout");
  });

  it("gives up by itself, although whoever sends pays no attention to the signal", async () => {
    const send: Send = () => new Promise(() => {});
    expect((await failure(transport(send)(new Request(URL_, { method: "POST" })))).code).toBe("timeout");
  });

  it("lets a cancellation through, and does not repeat it", async () => {
    const controller = new AbortController();
    const send = vi.fn<Send>(async () => {
      controller.abort();
      throw controller.signal.reason;
    });
    const call = transport(send)(new Request(URL_, { signal: controller.signal }));
    await expect(call).rejects.toMatchObject({ name: "AbortError" });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
