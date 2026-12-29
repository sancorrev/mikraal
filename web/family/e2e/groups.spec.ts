import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BREZO, BREZO_ALTO, FAMILY, RETAMA_LINK, RETAMA_LINK_ONLY, reachDetails, setScenario, signedIn } from "./account-helpers";
import { problemsWith } from "./contract";

const search = (page: Page) => page.getByLabel("Nombre o municipio");
const results = (page: Page) => page.locator("main ul li a");

test.describe("06 · find your group", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    await page.goto("/buscar-grupo");
  });

  test("searches from three letters, without accents or case, by name or town", async ({ page }) => {
    await expect(page.getByText("Escribe al menos tres letras")).toBeVisible();
    await search(page).fill("br");
    await page.waitForTimeout(500);
    await expect(results(page)).toHaveCount(0);
    await search(page).fill("BREZO");
    await expect(results(page)).toHaveCount(2);
    await expect(results(page).first()).toContainText("Brezo 214");
    await expect(results(page).first()).toContainText("Madrid");
    await expect(results(page).first()).toContainText("Plazo abierto");
    await expect(results(page).nth(1)).toContainText("Plazo cerrado");
    await search(page).fill("avila");
    await expect(results(page)).toHaveCount(1);
    await expect(results(page)).toContainText("Águilas 33");
    await search(page).fill("tenerife");
    await expect(results(page)).toContainText("Teide 8");
  });

  test("a group that only shows through its link never appears", async ({ page }) => {
    await search(page).fill("Retama");
    await expect(page.getByText("Puede que tu grupo no use mikraal o prefiera no salir aquí.", { exact: false })).toBeVisible();
    await expect(results(page)).toHaveCount(0);
    expect((await page.request.get(`/fake/v1/family/groups/${RETAMA_LINK_ONLY}/public`, { headers: FAMILY })).status()).toBe(404);
  });

  test("a result opens its profile, and back returns to the search", async ({ page }) => {
    await search(page).fill("Brezo");
    await results(page).first().click();
    await expect(page).toHaveURL(new RegExp(`/grupos/${BREZO}$`));
    await expect(page.getByRole("heading", { name: "Grupo Scout Brezo 214" })).toBeVisible();
    await page.getByRole("link", { name: "Volver" }).click();
    await expect(page).toHaveURL(/\/buscar-grupo$/);
  });

  test("the search text never goes in the page's address", async ({ page }) => {
    await search(page).fill("Brezo");
    await expect(results(page)).toHaveCount(2);
    expect(page.url()).not.toContain("Brezo");
  });

  test("offline, it says so; when the connection is back, it searches", async ({ page, context }) => {
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await search(page).fill("Brezo");
    await expect(page.getByText("No hay conexión. Cuando vuelva, inténtalo otra vez.")).toBeVisible();
    await expect(page.getByText("Sin conexión.", { exact: false }).first()).toBeVisible();
    await context.setOffline(false);
    await expect(results(page)).toHaveCount(2);
  });

  test("while searching it says so, and a failure says to try again", async ({ page }) => {
    await setScenario(page, "lento");
    await search(page).fill("Brezo");
    await expect(page.getByText("Buscando…")).toBeVisible();
    await expect(results(page)).toHaveCount(2, { timeout: 10_000 });
    await setScenario(page, "error");
    await search(page).fill("Brezo Alto");
    await expect(page.getByText("Algo ha fallado por nuestra parte.", { exact: false })).toBeVisible();
  });

  test("«Escanear QR» goes to its provisional screen", async ({ page }) => {
    await page.getByRole("link", { name: "Escanear QR" }).click();
    await expect(page.getByText("Aquí irá escanear el QR del grupo.")).toBeVisible();
  });
});

test.describe("07 · group profile", () => {
  test("open: sections with their ages, and «Pedir plaza»", async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    await page.goto(`/grupos/${BREZO}`);
    await expect(page.getByRole("heading", { level: 2, name: "Secciones" })).toBeVisible();
    await expect(page.getByText("Plazo abierto 2026–27")).toBeVisible();
    await expect(page.getByRole("listitem")).toHaveCount(6);
    await expect(page.getByRole("listitem").first()).toHaveText("Ardillas4–5 años");
    await expect(page.getByRole("link", { name: "Pedir plaza" })).toBeVisible();
    await page.getByRole("link", { name: "Ya estoy dentro" }).click();
    await expect(page.getByText("Aquí irá decir que ya estás en el grupo.")).toBeVisible();
  });

  test("closed: no application can start, and it says why", async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    await page.goto(`/grupos/${BREZO_ALTO}`);
    await expect(page.getByRole("heading", { name: "Grupo Scout Brezo Alto 61" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Pedir plaza" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Plazo cerrado" })).toBeDisabled();
    await expect(page.getByText("Ahora no se puede pedir plaza en este grupo.", { exact: false })).toBeVisible();
  });

  test("an unknown group says it is not available", async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    await page.goto(`/grupos/${RETAMA_LINK_ONLY}`);
    await expect(page.getByText("Este grupo no está disponible.", { exact: false })).toBeVisible();
  });

  test("the group's link opens one that is not in the search, also without a session yet", async ({ page }) => {
    await page.goto(`/enlaces/${RETAMA_LINK}`);
    await page.waitForURL(`**/entrar?volver=*`);
    await signedIn(page);
    await page.goto(`/enlaces/${RETAMA_LINK}`);
    await expect(page.getByRole("heading", { name: "Grupo Scout Retama 99" })).toBeVisible();
    const answer = await page.request.get(`/fake/v1/family/links/${RETAMA_LINK}`, { headers: FAMILY });
    expect(problemsWith("GroupPublicProfile", await answer.json())).toEqual([]);
  });

  test("a link the group has renewed says so, and asking again would not help", async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    await page.goto("/enlaces/un-enlace-que-ya-no-vale");
    await expect(page.getByText("Este enlace ya no vale. Pide al grupo uno nuevo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Intentarlo otra vez" })).toHaveCount(0);
  });

  test("a failure can be retried", async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    await setScenario(page, "error");
    await page.goto(`/grupos/${BREZO}`);
    await expect(page.getByText("Algo ha fallado por nuestra parte.", { exact: false })).toBeVisible();
    await setScenario(page, "normal");
    await page.getByRole("button", { name: "Intentarlo otra vez" }).click();
    await expect(page.getByRole("heading", { name: "Grupo Scout Brezo 214" })).toBeVisible();
  });
});

test.describe("who can search", () => {
  test("without a verified email the server refuses and the app sends the person to their step", async ({ page }) => {
    expect((await page.request.get("/fake/v1/family/groups?text=Brezo", { headers: FAMILY })).status()).toBe(401);
    await page.goto("/");
    await reachDetails(page);
    await page.goto("/buscar-grupo");
    await expect(page).toHaveURL(/\/crear-cuenta\/tus-datos$/);
  });
});

test.describe("the fake data follows the contract", () => {
  test("searchGroups and viewGroupPublicProfile answer with the contract's fields, and no more", async ({ page }) => {
    await page.goto("/");
    await signedIn(page);
    const found = await (await page.request.get("/fake/v1/family/groups?text=Brezo", { headers: FAMILY })).json();
    expect(problemsWith("GroupsFound", found)).toEqual([]);
    const profile = await (await page.request.get(`/fake/v1/family/groups/${BREZO}/public`, { headers: FAMILY })).json();
    expect(problemsWith("GroupPublicProfile", profile)).toEqual([]);
  });
});

test("06 and 07 have no axe violations", async ({ page }) => {
  await page.goto("/");
  await signedIn(page);
  await page.goto("/buscar-grupo");
  await search(page).fill("Brezo");
  await expect(results(page)).toHaveCount(2);
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.goto(`/grupos/${BREZO}`);
  await expect(page.getByText("Ardillas")).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations.map((v) => v.id)).toEqual([]);
});

test("keyboard only: search, open a result and reach «Pedir plaza»", async ({ page }) => {
  await page.goto("/");
  await signedIn(page);
  await page.goto("/buscar-grupo");
  await page.keyboard.press("Tab"); // back
  await page.keyboard.press("Tab");
  await expect(search(page)).toBeFocused();
  await page.keyboard.type("Brezo");
  await expect(results(page)).toHaveCount(2);
  await page.keyboard.press("Tab");
  await expect(results(page).first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Grupo Scout Brezo 214" })).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Pedir plaza" })).toBeFocused();
});

test("opened without connection, 06 says so and carries on when it is back", async ({ page }) => {
  await page.goto("/");
  await signedIn(page);
  await setScenario(page, "sin-conexion");
  await page.goto("/buscar-grupo");
  await expect(page.getByText("No hay conexión.", { exact: false })).toBeVisible();
  await setScenario(page, "normal");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.getByLabel("Nombre o municipio").fill("Brezo");
  await expect(results(page)).toHaveCount(2);
});
