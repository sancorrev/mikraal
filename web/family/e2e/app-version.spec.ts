import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { parse } from "yaml";
import { APP_VERSION, BREZO, signedIn } from "./account-helpers";

// The Mikraal-App header (contract: AppVersion): the app's version and nothing else.
const contract = parse(readFileSync(join(__dirname, "../../../contracts/generated/family.yaml"), "utf8")) as {
  components: { parameters: { AppVersion: { name: string; schema: { pattern: string } } } };
};
const header = contract.components.parameters.AppVersion;

test("every /v1/family call says the app's version, as the contract asks, without the operating system", async ({ page }) => {
  const said: (string | undefined)[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.includes("/v1/family/")) said.push(r.headers()[header.name.toLowerCase()]);
  });
  await page.goto("/");
  await signedIn(page);
  await page.goto("/buscar-grupo");
  await page.getByLabel("Nombre o municipio").fill("Brezo");
  await expect(page.getByText("Brezo Alto 61")).toBeVisible();
  await page.goto(`/grupos/${BREZO}`);
  await expect(page.getByText("Ardillas")).toBeVisible();

  expect(said.length).toBeGreaterThanOrEqual(2);
  for (const value of said) {
    expect(value).toBe(APP_VERSION);
    expect(value).toMatch(new RegExp(header.schema.pattern));
  }
});

test("without the version, or with an operating system in front, the server says app-version-required", async ({ page }) => {
  await page.goto("/");
  await signedIn(page);
  for (const headers of [{}, { [header.name]: "android/1.0.0" }, { [header.name]: "web/0.1.0" }]) {
    const answer = await page.request.get("/fake/v1/family/groups?text=Brezo", { headers });
    expect(answer.status()).toBe(400);
    expect((await answer.json()).code).toBe("app-version-required");
  }
  expect((await page.request.get("/fake/v1/family/groups?text=Brezo", { headers: { [header.name]: APP_VERSION } })).status()).toBe(200);
});
