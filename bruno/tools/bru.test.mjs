import { test } from "node:test";
import assert from "node:assert/strict";
import { readEnv, readRequest, normalizeRoute, normalizeUrl } from "./bru.mjs";

test("normalises Bruno urls and contract routes to the same format", () => {
  assert.equal(normalizeUrl("{{url}}/v1/family/children/{{child_id}}?x=1"), "/v1/family/children/{}");
  assert.equal(normalizeRoute("/v1/family/children/{childId}"), "/v1/family/children/{}");
  assert.equal(normalizeUrl("{{url}}/health"), "/health");
  assert.equal(normalizeUrl("{{url}}/v1/calendars/{{token}}.ics"), normalizeRoute("/v1/calendars/{token}.ics"));
  assert.equal(normalizeUrl("{{url}}/v1/{{a}}{{b}}"), "/v1/{{a}}{{b}}");
});

test("a request without assert or tests does not count", () => {
  const none = "meta {\n  name: x\n}\n\nget {\n  url: {{url}}/health\n  body: none\n}\n";
  assert.deepEqual(readRequest(none), { method: "GET", route: "/health", checks: false });
  const empty = none + "\nassert {\n}\n\ntests {\n  // nothing\n}\n";
  assert.equal(readRequest(empty).checks, false);
  assert.equal(readRequest(none + "\nassert {\n  res.status: eq 200\n}\n").checks, true);
  assert.equal(readRequest(none + "\ntests {\n  test(\"a\", function () { expect(1).to.equal(1); });\n}\n").checks, true);
});

test("what is not an HTTP request is ignored", () => {
  assert.equal(readRequest("meta {\n  name: folder\n}\n"), null);
});

test("reads the .env", () => {
  assert.deepEqual(readEnv("# c\nA=1\nB = \"two\"\n\nC='3'\n"), { A: "1", B: "two", C: "3" });
});
