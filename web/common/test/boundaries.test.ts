import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The two applications are separate: one can never import from the other, and each calls only its own API. They
// share web/common, which knows neither of them.
const web = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SKIPPED = new Set(["node_modules", ".next", "generated", "public", "test-results", "playwright-report"]);

function filesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return filesOf(path);
    return /\.(tsx?|mjs|css)$/.test(entry.name) ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".css")) return [...text.matchAll(/@(?:import|source|plugin|config)\s+["']([^"']+)["']/g)].map((m) => m[1]!);
  return ts.preProcessFile(text, true, true).importedFiles.map((i) => i.fileName);
}

/** Whether an import written in `file` leads into the workspace folder `target`. */
function leadsInto(target: string, file: string, name: string): boolean {
  if (name === `@mikraal/${target}` || name.startsWith(`@mikraal/${target}/`)) return true;
  return name.startsWith(".") && !relative(join(web, target), resolve(dirname(file), name)).startsWith("..");
}

const offences = (source: string, target: string) =>
  filesOf(join(web, source)).flatMap((file) =>
    importsOf(file)
      .filter((name) => leadsInto(target, file, name))
      .map((name) => `${relative(web, file)} → ${name}`),
  );

describe("boundaries between the applications", () => {
  it.each([
    ["kraal", "family"],
    ["family", "kraal"],
    ["common", "family"],
    ["common", "kraal"],
  ])("%s does not import from %s", (source, target) => expect(offences(source, target)).toEqual([]));

  it.each([
    ["kraal", "family"],
    ["family", "kraal"],
  ])("%s does not depend on %s in its package.json", (source, target) => {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync(join(web, source, "package.json"), "utf8"));
    expect(Object.keys({ ...dependencies, ...devDependencies })).not.toContain(`@mikraal/${target}`);
  });

  it.each([
    ["kraal", "/v1/family"],
    ["family", "/v1/kraal"],
  ])("%s never calls %s", (source, api) => {
    const callers = filesOf(join(web, source)).filter((file) => readFileSync(file, "utf8").includes(api));
    expect(callers.map((file) => relative(web, file))).toEqual([]);
  });

  it("recognises a forbidden import, however it is written", () => {
    const file = join(web, "kraal/lib/api/index.ts");
    expect(leadsInto("family", file, "@mikraal/family/lib/http")).toBe(true);
    expect(leadsInto("family", file, "../../../family/lib/http")).toBe(true);
    expect(leadsInto("family", file, "../../family-tree")).toBe(false);
    expect(leadsInto("family", file, "@mikraal/common/i18n")).toBe(false);
  });
});
