import { expect, test, type Page } from "@playwright/test";
import { setScenario } from "./account-helpers";
import { SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { addPages, call, documentPlace, documents, HEALTH_CARD, IDENTITY, inside, MARIO, NORA, pdf, photo } from "./inside-helpers";

// Packages 03 and 05: a child's record (16), their documents (17), delivering one (18) and its detail (24).

interface Sent {
  method: string;
  path: string;
  body: string | null;
}
function record(page: Page) {
  const sent: Sent[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/fake/")) sent.push({ method: r.method(), path, body: r.method() === "PUT" ? null : r.postData() });
  });
  return { sent, to: (part: string, method = "POST") => sent.filter((s) => s.method === method && s.path.includes(part)) };
}
const bodies = (sent: Sent[]) => sent.map((s) => JSON.parse(s.body ?? "{}") as Record<string, unknown>);
const send = (page: Page) => page.getByRole("button", { name: "Enviar documento" });

test("the record says what each guardian can and cannot do, without why", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`/familia/${NORA}`);
  await expect(page.getByText("Tarjeta sanitaria: rechazado, te toca a ti.")).toBeVisible();
  await expect(page.getByText("Puede ver la ficha, entregar documentos, recibir avisos y recoger a Nora")).toBeVisible();
  await expect(page.getByText("No puede firmar ni pagar")).toBeVisible();
  await page.getByRole("link", { name: "Ver sus documentos" }).click();
  await page.waitForURL(`**${documents(NORA)}`);
});

test("without the right to see the record: the name, and who decides it", async ({ page }) => {
  await inside(page, "sin-permiso", SERGIO);
  await page.goto("/familia");
  await expect(page.getByText("No puedes ver su ficha. Lo gestiona la coordinación del grupo.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Mario/ })).toHaveCount(0);
  // Nor by its address.
  for (const place of [`/familia/${MARIO}`, documents(MARIO), documentPlace(MARIO, HEALTH_CARD)]) {
    await page.goto(place);
    await expect(page.getByText("No puedes ver su ficha. Lo gestiona la coordinación del grupo.")).toBeVisible();
    await expect(page.getByText("Vidal Molina")).toHaveCount(0);
  }
});

test("a rejected one says the group's reason and is sent again; then it is in the group's hands", async ({ page }) => {
  await inside(page, "familia");
  const { to } = record(page);
  await page.goto(documents(NORA));
  await expect(page.getByText("«El reverso sale borroso y no se lee la fecha. ¿Puedes repetir esa foto?»")).toBeVisible();
  await page.getByRole("link", { name: "Enviar otra vez" }).click();
  await expect(page.getByRole("button", { name: "Añade una foto o un archivo" })).toBeDisabled();
  await addPages(page, photo("Nora por delante.jpg"), photo("Nora por detrás.jpg"));
  await expect(page.getByRole("button", { name: "Pon cuándo caduca" })).toBeDisabled();
  await page.getByLabel("Caduca el").fill("2028-06-30");
  await expect(page.getByText("30 de junio de 2028")).toBeVisible();
  // Two presses at once are one.
  await send(page).dblclick();
  await page.waitForURL(`**${documentPlace(NORA, HEALTH_CARD)}`);
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver las 2 páginas" })).toBeVisible();

  const uploads = bodies(to("/family/files"));
  expect(uploads.map((u) => u.name)).toEqual(["pagina-1.jpg", "pagina-2.jpg"]);
  for (const u of uploads) expect(problemsWith("NewFileUpload", u)).toEqual([]);
  const requests = bodies(to("/family/change-requests"));
  expect(requests).toHaveLength(1);
  expect(problemsWith("NewChangeRequest", requests[0])).toEqual([]);
  expect(requests[0]).toMatchObject({ memberId: NORA, documentTypeId: HEALTH_CARD, expiresOn: "2028-06-30", fileIds: uploads.map((u) => u.id) });
  expect(requests[0]!.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  // Going back does not open the form again.
  await page.goBack();
  await page.waitForURL(`**${documents(NORA)}`);
  await expect(page.getByRole("link", { name: /Tarjeta sanitaria En revisión/ })).toBeVisible();
});

test("a PDF without an expiry date, for one that does not expire", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`${documentPlace(MARIO, IDENTITY)}/entregar`);
  await expect(page.getByLabel("Caduca el")).toHaveCount(0);
  await addPages(page, pdf());
  await expect(page.getByText("PDF", { exact: true })).toBeVisible();
  await send(page).click();
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
  await expect(page.getByText("la secretaría", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver el documento" })).toBeVisible();
});

test("while uploading it says how much, and it can be cancelled without sending anything", async ({ page }) => {
  await inside(page, "familia");
  const { to } = record(page);
  await page.route("**/fake/storage/**", () => undefined);
  await page.goto(`${documentPlace(MARIO, IDENTITY)}/entregar`);
  await addPages(page, photo(), photo());
  await send(page).click();
  await expect(page.getByRole("heading", { name: "Subiendo tus fotos" })).toBeFocused();
  await expect(page.getByText(/Subiendo, \d+\s%/)).toBeVisible();
  await expect(page.getByText("En espera")).toBeVisible();
  await page.waitForTimeout(800); // Right after sending it is taken as the second press of a double one.
  await page.getByRole("button", { name: "Cancelar el envío" }).click();
  await expect(send(page)).toBeVisible();
  await expect(page.getByText("Página 2")).toBeVisible();
  expect(to("/family/change-requests")).toHaveLength(0);
});

test("a cut halfway keeps the photos, and trying again only uploads what is missing with the same ids", async ({ page }) => {
  await inside(page, "familia");
  const { to } = record(page);
  let puts = 0;
  await page.route("**/fake/storage/**", (route) => (++puts === 2 ? route.abort() : route.continue()));
  await page.goto(`${documentPlace(MARIO, IDENTITY)}/entregar`);
  await addPages(page, photo(), photo());
  await send(page).click();
  await expect(page.getByRole("heading", { name: "Falta por subir una foto" })).toBeFocused();
  await expect(page.getByText("No se ha subido")).toHaveCount(1);
  expect(to("/family/change-requests")).toHaveLength(0);
  await page.getByRole("button", { name: "Volver a intentarlo" }).click();
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
  expect(puts).toBe(3);
  const ids = bodies(to("/family/files")).map((u) => u.id);
  expect(ids).toHaveLength(3);
  expect(ids[2]).toBe(ids[1]);
});

test("a lost answer to the last step sends the same request again", async ({ page }) => {
  await inside(page, "familia");
  const { to } = record(page);
  let lost = false;
  await page.route("**/family/change-requests", async (route) => {
    if (lost) return route.continue();
    lost = true;
    // It did arrive; the answer did not.
    await route.fetch();
    return route.abort();
  });
  await page.goto(`${documentPlace(MARIO, IDENTITY)}/entregar`);
  await addPages(page, photo());
  await send(page).click();
  await expect(page.getByRole("heading", { name: "No se ha podido enviar" })).toBeVisible();
  await page.getByRole("button", { name: "Volver a intentarlo" }).click();
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
  const [first, second] = bodies(to("/family/change-requests"));
  expect(second).toEqual(first);
  const detail = await call<{ history: unknown[] }>(page, "GET", `/v1/family/children/${MARIO}/documents/${IDENTITY}`);
  expect(detail.history).toHaveLength(1);
});

test("what cannot be sent is said before uploading, and a page can be removed or seen big", async ({ page }) => {
  await inside(page, "familia");
  const { to } = record(page);
  await page.goto(`${documentPlace(MARIO, IDENTITY)}/entregar`);
  await addPages(page, { name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await expect(page.getByText("Ese archivo no sirve. Tiene que ser una foto o un PDF.")).toBeVisible();
  await addPages(page, { name: "grande.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await expect(page.getByText("Ese archivo pesa demasiado.", { exact: false })).toBeVisible();
  await addPages(page, ...Array.from({ length: 11 }, () => photo()));
  await expect(page.getByText("Puedes enviar hasta 10 páginas.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Quitar la página/ })).toHaveCount(10);
  await page.getByRole("button", { name: "Quitar la página 10" }).click();
  await expect(page.getByRole("button", { name: /Quitar la página/ })).toHaveCount(9);
  await page.getByRole("button", { name: "Ver la página 1 en grande" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(to("/family/files")).toHaveLength(0);
});

test("a date already past is said beside the field", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`${documentPlace(NORA, HEALTH_CARD)}/entregar`);
  await addPages(page, photo());
  await page.getByLabel("Caduca el").fill("2020-01-01");
  await send(page).click();
  await expect(page.getByText("Esa fecha ya ha pasado.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Caduca el")).toHaveAttribute("aria-invalid", "true");
});

test("without a connection the photos can be prepared, but not sent", async ({ page, context }) => {
  await inside(page, "familia");
  await page.goto(`${documentPlace(MARIO, IDENTITY)}/entregar`);
  await addPages(page, photo());
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Puedes preparar las fotos", { exact: false })).toBeVisible();
  await expect(send(page)).toBeDisabled();
  await context.setOffline(false);
  await expect(send(page)).toBeEnabled();
});

test("opening a document asks for its link only when pressed, once each time", async ({ page, context }) => {
  await inside(page, "familia");
  const { to } = record(page);
  await page.goto(documentPlace(MARIO, HEALTH_CARD));
  await page.getByRole("button", { name: "Ver las 2 páginas" }).click();
  await expect(page.getByRole("button", { name: "Abrir la página 2" })).toBeVisible();
  expect(to("/link", "GET")).toHaveLength(0);
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Abrir la página 2" }).click();
  await opened;
  await expect(page.getByRole("button", { name: "Abrir la página 2" })).toHaveText("Página 2");
  expect(to("/link", "GET")).toHaveLength(1);

  // It failed: it says so and does not try again on its own.
  await setScenario(page, "error");
  await page.getByRole("button", { name: "Abrir la página 1" }).click();
  await expect(page.locator("main").getByText(/podemos|fallado/)).toBeVisible();
  await page.waitForTimeout(600);
  expect(to("/link", "GET")).toHaveLength(2);
});

test("withdrawing asks first, and afterwards another can be sent", async ({ page }) => {
  await inside(page, "familia");
  const { to } = record(page);
  await page.goto(documentPlace(MARIO, HEALTH_CARD));
  await page.getByRole("link", { name: "Retirar el envío" }).click();
  await expect(page.getByRole("heading", { name: "¿Retirar el envío?" })).toBeVisible();
  await page.getByRole("link", { name: "Volver al documento" }).click();
  expect(to("/withdraw")).toHaveLength(0);
  await page.getByRole("link", { name: "Retirar el envío" }).click();
  await page.getByRole("button", { name: "Retirar el envío" }).dblclick();
  await expect(page.getByRole("heading", { name: "Falta entregarlo" })).toBeVisible();
  await expect(page.getByText("Retirado", { exact: true })).toBeVisible();
  expect(to("/withdraw")).toHaveLength(1);
});

test("one already reviewed cannot be withdrawn, and it says so", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(`${documentPlace(MARIO, HEALTH_CARD)}/retirar`);
  await page.route("**/withdraw", (r) => r.fulfill({ status: 409, contentType: "application/problem+json", json: { code: "change-request-already-resolved" } }));
  await page.getByRole("button", { name: "Retirar el envío" }).click();
  await expect(page.getByText("El grupo ya lo ha revisado y no se puede retirar.")).toBeVisible();
});

test("nothing personal stays in the browser, and the photos are let go", async ({ page }) => {
  await page.addInitScript(() => {
    const live = new Set<string>();
    const [create, revoke] = [URL.createObjectURL.bind(URL), URL.revokeObjectURL.bind(URL)];
    URL.createObjectURL = (b: Blob) => {
      const url = create(b);
      live.add(url);
      return url;
    };
    URL.revokeObjectURL = (u: string) => {
      live.delete(u);
      revoke(u);
    };
    (window as unknown as { live: Set<string> }).live = live;
  });
  const said: string[] = [];
  page.on("console", (m) => said.push(m.text()));
  await inside(page, "familia");
  await page.goto("/inicio");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(documents(NORA));
  await page.getByRole("link", { name: "Enviar otra vez" }).click();
  await addPages(page, photo());
  await page.getByLabel("Caduca el").fill("2028-06-30");
  expect(await page.evaluate(() => (window as unknown as { live: Set<string> }).live.size)).toBe(1);
  await send(page).click();
  await expect(page.getByRole("heading", { name: "En revisión" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { live: Set<string> }).live.size)).toBe(0);

  const kept = await page.evaluate(async () => {
    const cached: string[] = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) cached.push(new URL(r.url).pathname);
    return { local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage), cached, databases: (await indexedDB.databases()).map((d) => d.name) };
  });
  expect(kept.cached.every((p) => p === "/" || p === "/manifest.webmanifest" || /^\/(_next\/static|brand|icons)\//.test(p))).toBe(true);
  expect(`${kept.local}${kept.session}${said.join()}${page.url()}`).not.toMatch(/Nora|Vidal|Molina|Tarjeta|example\.com/);
  expect(kept.databases.filter((d) => d !== "mikraal")).toEqual([]);
});
