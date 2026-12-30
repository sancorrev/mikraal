import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { readOpened } from "@/lib/notifications/open";

// The service worker as it is served, with a browser made for the test. A push here is a simulated one.
const CODE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const GROUP = "0193f1a0-0000-7000-a000-000000000021";
const NOTICE = "0193f1a0-0000-7000-a000-000000000711";
const PUSH = "0193f1a0-0000-7000-a000-000000000099";

interface Shown {
  title: string;
  options: { body: string; tag?: string; data: { address: string } };
}
interface Window {
  url: string;
  focus: () => Promise<void>;
  navigate: (to: string) => Promise<unknown>;
}

function worker(windows: Window[] = []) {
  const heard: Record<string, (event: unknown) => void> = {};
  const shown: Shown[] = [];
  const opened: string[] = [];
  const stored: string[] = [];
  const cache = { addAll: async (all: string[]) => void stored.push(...all), put: async (r: { url: string }) => void stored.push(r.url) };
  const self = {
    addEventListener: (type: string, listener: (event: unknown) => void) => (heard[type] = listener),
    location: { origin: "https://app.example" },
    registration: { showNotification: async (title: string, options: Shown["options"]) => void shown.push({ title, options }) },
    clients: { claim: () => undefined, matchAll: async () => windows, openWindow: async (to: string) => void opened.push(to) },
  };
  const caches = { open: async () => cache, keys: async () => ["shell-v2", "shell-v3"], delete: async (k: string) => void stored.push(`deleted ${k}`), match: async () => undefined };
  const fetch = async () => ({ ok: true, clone: () => ({}) });
  runInNewContext(CODE, { self, caches, fetch, URL, URLSearchParams, Response, Promise });
  const send = async (type: string, event: Record<string, unknown>) => {
    const waiting: Promise<unknown>[] = [];
    let answered: Promise<unknown> | undefined;
    heard[type]!({ waitUntil: (p: Promise<unknown>) => waiting.push(p), respondWith: (p: Promise<unknown>) => (answered = p), ...event });
    await Promise.all(waiting);
    await answered;
    return answered !== undefined;
  };
  return { shown, opened, stored, send, push: (said: unknown) => send("push", { data: { json: () => said } }) };
}
const said = (data: unknown, more = {}) => ({ id: PUSH, title: "Brezo 214 · Nuevo aviso", body: "Ábrelo en la app para leerlo.", data, ...more });
const notice = { kind: "notice", screen: "notice", groupId: GROUP, referenceId: NOTICE };

async function pressed(data: unknown, windows: Window[] = []) {
  const w = worker(windows);
  await w.push(said(data));
  let closed = false;
  await w.send("notificationclick", { notification: { data: w.shown[0]!.options.data, close: () => (closed = true) } });
  expect(closed).toBe(true);
  return w.opened;
}

describe("a push", () => {
  it("shows what the server says and nothing else, once for each one", async () => {
    const w = worker();
    await w.push(said(notice, { name: "Nora", options: { image: "https://example.com/x.png" } }));
    expect(w.shown).toEqual([{ title: "Brezo 214 · Nuevo aviso", options: { body: "Ábrelo en la app para leerlo.", tag: PUSH, icon: "/icons/icono-192.png", data: { address: `/abrir#screen=notice&groupId=${GROUP}&referenceId=${NOTICE}` } } }]);
    expect(JSON.stringify(w.shown)).not.toContain("Nora");
    expect(w.stored).toEqual([]);
  });
  it("that cannot be read still shows something, as the browser asks", async () => {
    const w = worker();
    for (const data of [undefined, null, { json: () => { throw new Error("not JSON"); } }, { json: () => "text" }, { json: () => ({ title: { toString: () => "x" } }) }]) await w.send("push", { data });
    expect(w.shown.map((s) => [s.title, s.options.body, s.options.data.address])).toEqual(Array(5).fill(["mikraal", "", "/abrir#screen=home"]));
  });
});

describe("pressing it", () => {
  it("opens the app's own page, never an address that came in it", async () => {
    for (const data of [
      { screen: "https://example.com", url: "https://example.com", referenceId: "//example.com" },
      { screen: "notice", referenceId: "../../entrar?volver=https://example.com" },
      { screen: "javascript:alert(1)", groupId: 7 },
      { screen: "toString" },
      undefined,
      "https://example.com",
    ]) {
      const [to] = await pressed(data);
      expect(to).toMatch(/^\/abrir#screen=(home|notice)$/);
    }
  });
  it("a notification of an activity opens it, without saying which one in what is shown", async () => {
    const w = worker();
    await w.push(said({ kind: "activity-published", screen: "activity", groupId: GROUP, referenceId: NOTICE }));
    expect(w.shown[0]!.options.data.address).toBe(`/abrir#screen=activity&groupId=${GROUP}&referenceId=${NOTICE}`);
    expect(readOpened(new URL(w.shown[0]!.options.data.address, "https://app.example").hash)).toEqual({ screen: "activity", groupId: GROUP, referenceId: NOTICE });
  });
  it("uses a window that is open, but not one where somebody may be writing", async () => {
    const moved: string[] = [];
    const window = (path: string, works = true): Window => ({
      url: `https://app.example${path}`, focus: async () => undefined,
      navigate: async (to) => {
        if (!works) throw new TypeError("not controlled");
        moved.push(to);
        return {};
      },
    });
    const address = `/abrir#screen=notice&groupId=${GROUP}&referenceId=${NOTICE}`;
    expect(await pressed(notice, [window("/familia/yo/salud/rellenar"), window("/inicio")])).toEqual([]);
    expect(moved).toEqual([address]);
    expect(await pressed(notice, [window("/familia/yo/salud/rellenar")])).toEqual([address]);
    expect(await pressed(notice, [window("/avisos", false)])).toEqual([address]);
    expect(moved).toHaveLength(1);
  });
  it("the page reads the same thing that was sent, and only that", async () => {
    const [to] = await pressed(notice);
    expect(readOpened(new URL(to!, "https://app.example").hash)).toEqual({ screen: "notice", groupId: GROUP, referenceId: NOTICE });
    expect(readOpened("#screen=//example.com&groupId=x&referenceId=../y")).toEqual({ screen: "home", groupId: undefined, referenceId: undefined });
    expect(readOpened("")).toEqual({ screen: "home", groupId: undefined, referenceId: undefined });
  });
});

describe("what it keeps", () => {
  it("only the shell: no answer of the API, nor a page that was opened", async () => {
    const w = worker();
    const get = (path: string, mode = "cors") => w.send("fetch", { request: { method: "GET", url: `https://app.example${path}`, mode } });
    expect(await get("/v1/family/notices")).toBe(false);
    expect(await get("/fake/v1/family/home")).toBe(false);
    await get("/avisos", "navigate");
    await get("/abrir", "navigate");
    expect(w.stored).toEqual([]);
    await get("/_next/static/a.js");
    expect(w.stored).toEqual(["https://app.example/_next/static/a.js"]);
  });
  it("the version before goes away", async () => {
    const w = worker();
    await w.send("activate", {});
    expect(w.stored).toEqual(["deleted shell-v2"]);
  });
});
