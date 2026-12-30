import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { changeKind } from "@/lib/change";
import { cn } from "@/lib/cn";
import { dataSource, routeExtensions } from "@/lib/data-source";
import { initials } from "@/lib/initials";
import { failed, LOADING, reloading, type Resource } from "@/lib/resource";
import { nextAfter } from "@/lib/review-queue";
import { allState, allToggled, inView, toggled } from "@/lib/selection";
import { TABLET_FROM } from "@/lib/use-is-phone";

describe("selection of a table", () => {
  const ids = ["a", "b", "c"];
  it("adds and takes away without touching the original", () => {
    const before = new Set(["a"]);
    expect([...toggled(before, "b")]).toEqual(["a", "b"]);
    expect([...toggled(before, "a")]).toEqual([]);
    expect([...before]).toEqual(["a"]);
  });
  it("says all, some or none, and with no rows, none", () => {
    expect(allState(new Set(ids), ids)).toBe(true);
    expect(allState(new Set(["b"]), ids)).toBe("indeterminate");
    expect(allState(new Set(["z"]), ids)).toBe(false);
    expect(allState(new Set(), [])).toBe(false);
  });
  it("acts only on rows in view", () => expect(inView(new Set(["z", "c", "a"]), ids)).toEqual(["a", "c"]));
  it("from some it goes to all, and from all to none", () => {
    expect([...allToggled(new Set(["b"]), ids)]).toEqual(ids);
    expect([...allToggled(new Set(ids), ids)]).toEqual([]);
  });
});

describe("review queue", () => {
  it("opens the next, the previous after the last, and nothing after the only one", () => {
    expect(nextAfter(["a", "b", "c"], "b")).toBe("c");
    expect(nextAfter(["a", "b", "c"], "c")).toBe("b");
    expect(nextAfter(["a"], "a")).toBeUndefined();
  });
});

describe("what changes", () => {
  it("tells new, removed, changed and the same", () => {
    expect(changeKind(undefined, "CEIP Los Fresnos")).toBe("added");
    expect(changeKind("600 000 105", " ")).toBe("removed");
    expect(changeKind("Olmo 4", "Olmo 5")).toBe("changed");
    expect(changeKind("Olmo 4", "Olmo 4 ")).toBe("same");
    expect(changeKind(undefined, "")).toBe("same");
  });
});

describe("what a screen loads", () => {
  const ready: Resource<string> = { status: "ready", data: "Lucía" };
  const offline = new ApiError("offline");
  it("keeps what is on screen when refreshing fails", () => {
    expect(reloading(ready)).toBe(ready);
    expect(failed(ready, offline)).toEqual({ ...ready, problem: offline });
    expect(failed(LOADING, offline)).toEqual({ status: "failed", problem: offline });
  });
  it.each(["unauthenticated", "session-closed", "second-factor-required"])("keeps nothing personal with %s", (code) => {
    expect(failed(ready, new ApiError(code, 401))).not.toHaveProperty("data");
  });
});

describe("invented data", () => {
  it("cannot be turned on in production, not even asking for it", () => {
    expect(dataSource({})).toBe("api");
    expect(dataSource({ MIKRAAL_DEPLOYMENT: "production" })).toBe("api");
    expect(() => dataSource({ MIKRAAL_DATA: "fake" })).toThrow(/production/);
    expect(dataSource({ MIKRAAL_DEPLOYMENT: "local" })).toBe("fake");
    expect(dataSource({ MIKRAAL_DEPLOYMENT: "local", MIKRAAL_DATA: "api" })).toBe("api");
  });
  it("leaves the gallery, the simulator and the fake server without a route", () => {
    expect(routeExtensions("api").some((e) => e.startsWith("dev."))).toBe(false);
  });
});

describe("small things", () => {
  it("keeps the text style next to the text colour", () => {
    expect(cn("text-body text-ink", "text-small")).toBe("text-ink text-small");
    expect(cn("h-row min-h-control p-4", "h-auto min-h-main")).toBe("p-4 h-auto min-h-main");
  });
  it("writes the initials", () => expect(initials("óscar  Benítez Rey")).toBe("ÓB"));
});

describe("what is a phone", () => {
  it("is narrower than where the `tablet:` styles start", () => {
    const theme = readFileSync(new URL("../../common/src/generated/kraal-theme.css", import.meta.url), "utf8");
    expect(theme).toContain(`--breakpoint-tablet: ${TABLET_FROM};`);
  });
});
