import { describe, expect, it, vi } from "vitest";
import { deliver, type Page } from "@/lib/documents/deliver";
import { ApiError } from "@/lib/http";

const page = (n: number, state: Page["state"] = "ready"): Page => ({ key: `k${n}`, fileId: `f${n}`, blob: new Blob(["made up"]), mimeType: "image/jpeg", state, sent: 0 });
const delivery = { requestId: "r1", memberId: "m1", typeId: "t1", expiresOn: "2028-06-30" };

function setup(pages: Page[]) {
  const api = {
    startUpload: vi.fn(async (f: { id: string }) => ({ id: f.id, uploadUrl: "https://store.example.com/x", method: "PUT" as const, headers: {}, expiresAt: "" })),
    submit: vi.fn(async (r: unknown) => r as never),
  };
  const put = vi.fn(async () => undefined);
  const controller = new AbortController();
  let current = pages;
  const change = (key: string, patch: Partial<Page>) => (current = current.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  return { api, put, controller, pages: () => current, run: () => deliver(delivery, current, { api, put }, change, controller.signal) };
}

describe("delivering a document (package 05)", () => {
  it("uploads each page with a name that says nothing, and then sends one request", async () => {
    const t = setup([page(1), page(2)]);
    await t.run();
    expect(t.api.startUpload.mock.calls.map(([f]) => (f as unknown as { name: string }).name)).toEqual(["pagina-1.jpg", "pagina-2.jpg"]);
    expect(t.api.submit).toHaveBeenCalledExactlyOnceWith({ id: "r1", memberId: "m1", documentTypeId: "t1", fileIds: ["f1", "f2"], expiresOn: "2028-06-30" });
  });

  it("trying again uploads only what is missing, with the same ids", async () => {
    const t = setup([page(1), page(2)]);
    t.put.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new ApiError("offline", 0));
    await expect(t.run()).rejects.toMatchObject({ code: "offline" });
    expect(t.pages().map((p) => p.state)).toEqual(["uploaded", "failed"]);
    expect(t.api.submit).not.toHaveBeenCalled();
    await t.run();
    expect(t.api.startUpload.mock.calls.map(([f]) => f.id)).toEqual(["f1", "f2", "f2"]);
    expect(t.api.submit).toHaveBeenCalledOnce();
  });

  it("a lost answer to the request sends the same id again, without uploading twice", async () => {
    const t = setup([page(1)]);
    t.api.submit.mockRejectedValueOnce(new ApiError("offline", 0));
    await expect(t.run()).rejects.toBeInstanceOf(ApiError);
    await t.run();
    expect(t.put).toHaveBeenCalledOnce();
    expect(t.api.submit.mock.calls.map(([r]) => (r as { id: string }).id)).toEqual(["r1", "r1"]);
  });

  it("a file the server can no longer use is uploaded again with another id", async () => {
    const t = setup([page(1)]);
    t.api.submit.mockRejectedValueOnce(new ApiError("file-not-uploaded", 409));
    await expect(t.run()).rejects.toMatchObject({ code: "file-not-uploaded" });
    expect(t.pages()[0]).toMatchObject({ state: "ready" });
    expect(t.pages()[0]!.fileId).not.toBe("f1");
  });

  it("cancelled halfway, nothing is sent to the group", async () => {
    const t = setup([page(1)]);
    t.put.mockImplementationOnce(async () => {
      t.controller.abort();
      throw new DOMException("Cancelled", "AbortError");
    });
    await expect(t.run()).rejects.toThrow();
    expect(t.pages()[0]!.state).toBe("ready");
    expect(t.api.submit).not.toHaveBeenCalled();
  });
});
