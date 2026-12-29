import { expect, test, type Page } from "@playwright/test";
import { SERGIO } from "./application-helpers";
import { problemsWith } from "./contract";
import { call, inside, MARIO, NORA, SOFIA_PRIETO, writtenDown } from "./inside-helpers";

// Package 08, 30 of docs/diseno/app/propuestas. The people and their data are invented.

const form = (whose: string) => `/familia/${whose}/datos/cambiar`;
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
interface Changes {
  changeRequests: { id: string; status: string; fields: string[]; before: Record<string, unknown>; value: Record<string, unknown> }[];
}
const changes = (page: Page, whose: string) => call<Changes>(page, "GET", `/v1/family/children/${whose}/data-change-requests`);
const sends = (page: Page) => {
  const sent: { to: string; body: { id: string; fields: string[] } }[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().endsWith("/data-change-requests") && sent.push({ to: r.url().split("/").at(-2)!, body: r.postDataJSON() }));
  return sent;
};
async function newAddress(page: Page) {
  await press(page, /Domicilio/);
  await page.getByLabel("Calle, número y piso").fill("Calle Nueva 8, 3.º C");
  await page.getByLabel("Código postal").fill("28802");
}

test("only what changes is asked for, once", async ({ page }) => {
  await inside(page, "familia");
  const sent = sends(page);
  await page.goto(`/familia/${NORA}`);
  await page.getByRole("link", { name: "Pedir un cambio" }).click();
  await expect(page.getByRole("button", { name: "Cambia algún dato" })).toBeDisabled();
  await page.getByLabel(/Teléfono/).fill("600 000 009");
  await page.getByRole("button", { name: "Enviar el cambio" }).dblclick();
  await expect(title(page, "Enviado")).toBeFocused();
  await expect(page.getByText("Lo confirmará la secretaría. Te avisaremos.")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(problemsWith("NewDataChange", sent[0]!.body)).toEqual([]);
  expect(sent[0]!.body).toMatchObject({ fields: ["phone"], before: { phone: "600 000 002" }, value: { phone: "600 000 009" } });
  await press(page, "Ver la ficha");
  await expect(page.getByText("Teléfono, en revisión.")).toBeVisible();
  // Until it is approved, the record says what it said.
  await expect(page.getByText("600 000 002")).toBeVisible();
});

test("a new address for both: it comes marked, and each one gets a request of its own", async ({ page }) => {
  await inside(page, "datos-en-revision");
  const sent = sends(page);
  await page.goto(form(NORA));
  await newAddress(page);
  for (const name of [/Nora/, /Mario/]) await expect(page.getByRole("checkbox", { name })).toBeChecked();
  await press(page, "Usar este domicilio");
  await expect(page.getByRole("button", { name: /Domicilio nuevo/ })).toContainText("También para Mario");
  await press(page, "Enviar el cambio");
  await expect(page.getByText("Datos de Nora y Mario")).toBeVisible();
  expect(sent.map((s) => [s.to, s.body.fields])).toEqual([
    // What was under review goes again: a new request takes the place of the open one.
    [NORA, ["address", "phone"]],
    [MARIO, ["address"]],
  ]);
  expect((await changes(page, NORA)).changeRequests[0]!.value).toMatchObject({ phone: "600 000 003", address: { postalCode: "28802" } });
});

test("whoever does not live there is unmarked, and nobody's cannot be sent", async ({ page }) => {
  await inside(page, "familia");
  const sent = sends(page);
  await page.goto(form(NORA));
  await newAddress(page);
  await page.getByRole("checkbox", { name: /Nora/ }).click();
  await page.getByRole("checkbox", { name: /Mario/ }).click();
  await expect(page.getByRole("button", { name: "Marca quién vive ahí" })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Mario/ }).click();
  await press(page, "Usar este domicilio");
  await expect(page.getByRole("button", { name: /Domicilio nuevo/ })).toContainText("Solo para Mario");
  await press(page, "Enviar el cambio");
  await expect(page.getByText("Datos de Mario")).toBeVisible();
  expect(sent.map((s) => s.to)).toEqual([MARIO]);
});

test("if only one of two arrives it says whose, and trying again sends only the other", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(form(NORA));
  await newAddress(page);
  await press(page, "Usar este domicilio");
  await page.route(`**/children/${MARIO}/data-change-requests`, (route) => (route.request().method() === "POST" ? route.abort("connectionreset") : route.fallback()));
  await press(page, "Enviar el cambio");
  await expect(page.getByText("Se ha enviado el cambio de Nora. Falta el de Mario: vuelve a intentarlo.")).toBeVisible();
  const [first] = (await changes(page, NORA)).changeRequests;
  await page.unroute(`**/children/${MARIO}/data-change-requests`);
  const sent = sends(page);
  await press(page, "Enviar el cambio");
  await expect(title(page, "Enviado")).toBeVisible();
  expect(sent.map((s) => s.to)).toEqual([MARIO]);
  expect((await changes(page, NORA)).changeRequests.map((c) => c.id)).toEqual([first!.id]);
});

for (const [status, code, why] of [[403, "missing-right", "ya no puedes cambiar sus datos."], [404, "not-found", "ya no puedes cambiar sus datos."], [400, "invalid-request", "hay algún dato que no vale. Revísalo y vuelve a enviarlo."]] as const) {
  test(`if the second of two is refused with ${status} it says that the first did arrive, and only the other is sent again`, async ({ page }) => {
    await inside(page, "familia");
    await page.goto(form(NORA));
    await newAddress(page);
    await press(page, "Usar este domicilio");
    await page.route(`**/children/${MARIO}/data-change-requests`, (route) =>
      route.request().method() === "POST" ? route.fulfill({ status, contentType: "application/problem+json", body: JSON.stringify({ type: "about:blank", status, code }) }) : route.fallback(),
    );
    await press(page, "Enviar el cambio");
    await expect(page.getByText(`Se ha enviado el cambio de Nora. El de Mario no: ${why}`)).toBeVisible();
    // What was written is still there.
    await expect(page.getByRole("button", { name: /Domicilio nuevo/ })).toContainText("Calle Nueva 8");
    await page.unroute(`**/children/${MARIO}/data-change-requests`);
    const sent = sends(page);
    await press(page, "Enviar el cambio");
    await expect(title(page, "Enviado")).toBeVisible();
    expect(sent.map((s) => s.to)).toEqual([MARIO]);
    expect((await changes(page, NORA)).changeRequests).toHaveLength(1);
  });
}

test("something under review can be written again", async ({ page }) => {
  await inside(page, "datos-en-revision");
  await page.goto(form(NORA));
  await press(page, /Teléfono de Nora · En revisión/);
  await expect(page.getByLabel(/Teléfono/)).toBeFocused();
  await expect(page.getByLabel(/Teléfono/)).toHaveValue("600 000 003");
  await page.getByLabel(/Teléfono/).fill("600 000 004");
  await press(page, "Enviar el cambio");
  await expect(title(page, "Enviado")).toBeVisible();
  const [open, ...rest] = (await changes(page, NORA)).changeRequests;
  expect(open).toMatchObject({ fields: ["phone"], before: { phone: "600 000 002" }, value: { phone: "600 000 004" } });
  expect(rest).toEqual([]);
});

test("something that is not valid says what, and is not sent", async ({ page }) => {
  await inside(page, "familia");
  const sent = sends(page);
  await page.goto(form(NORA));
  await page.getByLabel(/Teléfono/).fill("seis cero cero");
  await press(page, "Enviar el cambio");
  await expect(page.getByLabel(/Teléfono/)).toBeFocused();
  await expect(page.getByLabel(/Teléfono/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/^Revisa el teléfono/)).toBeVisible();
  await newAddress(page);
  await page.getByLabel("Código postal").fill("288");
  await expect(page.getByRole("button", { name: "El código postal son 5 números" })).toBeDisabled();
  expect(sent).toEqual([]);
});

test("if another guardian asked for something meanwhile, nothing is sent and theirs is not lost", async ({ page }) => {
  await inside(page, "familia");
  await page.goto(form(NORA));
  await page.getByLabel("Colegio").fill("CEIP Otro Inventado");
  await call(page, "POST", `/v1/family/children/${NORA}/data-change-requests`, { id: "0193f1a0-0000-7000-a000-000000000998", fields: ["phone"], before: { phone: "600 000 002" }, value: { phone: "600 000 007" } });
  const sent = sends(page);
  await press(page, "Enviar el cambio");
  await expect(page.getByText(/^Mientras escribías ha habido otro cambio y no se ha enviado nada/)).toBeVisible();
  await expect(page.getByText("600 000 007")).toBeVisible();
  expect(sent).toEqual([]);
  await press(page, "Enviar el cambio");
  await expect(title(page, "Enviado")).toBeVisible();
  expect((await changes(page, NORA)).changeRequests[0]!.value).toEqual({ phone: "600 000 007", school: "CEIP Otro Inventado" });
});

test("without a connection it says so and does not send, and leaving with something written warns first", async ({ page, context }) => {
  await inside(page, "familia");
  await page.goto(`/familia/${NORA}`);
  await page.getByRole("link", { name: "Pedir un cambio" }).click();
  await page.getByLabel("Nombre").fill("Zarzamora");
  await context.setOffline(true);
  await expect(page.getByRole("button", { name: "Enviar el cambio" })).toBeDisabled();
  await expect(page.getByText(/^Sin conexión\. Puedes seguir escribiendo/)).toBeVisible();
  await context.setOffline(false);
  expect(await writtenDown(page)).not.toContain("Zarzamora");
  await page.goBack();
  await expect(title(page, "¿Sales sin enviarlo?")).toBeFocused();
  await press(page, "Seguir escribiendo");
  await expect(page.getByLabel("Nombre")).toHaveValue("Zarzamora");
  await press(page, "Cerrar");
  await press(page, "Salir y perderlo");
  await page.waitForURL(`**/familia/${NORA}`);
});

test("an answer that approves a part says which, why not the other, and leads to correct it", async ({ page }) => {
  await inside(page, "datos-en-parte");
  await page.goto(`/familia/${NORA}`);
  await page.getByRole("link", { name: /Respuesta al último cambio/ }).click();
  await expect(title(page, "Aprobado en parte")).toBeVisible();
  await expect(page.locator("section").filter({ hasText: "Teléfono: no aprobado" })).toContainText("«Falta una cifra. ¿Puedes revisarlo?»");
  await expect(page.locator("section").filter({ hasText: "Domicilio: aprobado" })).toContainText("Calle Nueva 8, 3.º C");
  await page.getByRole("link", { name: "Corregir el teléfono" }).click();
  await expect(page.getByLabel(/Teléfono/)).toHaveValue("600 000 03");
  await page.getByLabel(/Teléfono/).fill("600 000 030");
  await press(page, "Enviar el cambio");
  await expect(title(page, "Enviado")).toBeVisible();
  expect((await changes(page, NORA)).changeRequests[0]).toMatchObject({ fields: ["phone"] });
  // It came from the answer, but «Ver la ficha» leads to the record.
  await press(page, "Ver la ficha");
  await page.waitForURL(`**/familia/${NORA}`);
});

test("a rejected change alters nothing and keeps what was sent", async ({ page }) => {
  await inside(page, "datos-rechazados");
  await page.goto(`/familia/${NORA}`);
  await expect(page.getByText("Calle Inventada 1, 2.º B")).toBeVisible();
  await page.getByRole("link", { name: /Respuesta al último cambio/ }).click();
  await expect(title(page, "No aprobado")).toBeVisible();
  await expect(page.getByText("Calle Nueva 8, 3.º C")).toBeVisible();
  await page.getByRole("link", { name: "Corregir el domicilio" }).click();
  await expect(page.getByLabel("Calle, número y piso")).toHaveValue("Calle Nueva 8, 3.º C");
});

test("the home leads to what was asked for, without saying what it is", async ({ page }) => {
  await inside(page, "datos-en-revision");
  await page.goto("/inicio");
  await page.getByRole("link", { name: /Un cambio de Nora/ }).click();
  await expect(title(page, "El cambio enviado")).toBeVisible();
  await expect(page.locator("dl > div")).toHaveText(["Antes600 000 002", "Ahora600 000 003"]);
});

test("who cannot change them is told who manages it, and has no way to", async ({ page }) => {
  await inside(page, "salud-solo-ver", SERGIO);
  await page.goto(`/familia/${NORA}`);
  await expect(page.getByRole("heading", { name: "Sus datos" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir un cambio" })).toHaveCount(0);
  await page.goto(form(NORA));
  await expect(title(page, "No puedes cambiar estos datos")).toBeVisible();
});

test("an adult is spoken to, and nobody else is asked about", async ({ page }) => {
  await inside(page, "titular", SOFIA_PRIETO);
  const sent = sends(page);
  await page.goto(form("yo"));
  await newAddress(page);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await press(page, "Usar este domicilio");
  await press(page, "Enviar el cambio");
  await expect(title(page, "Enviado")).toBeVisible();
  expect(sent.map((s) => s.to)).toEqual(["me"]);
});

for (const family of ["familia", "datos-en-revision", "datos-en-parte", "datos-rechazados", "datos-aprobados"] as const) {
  test(`the fake data changes of ${family} follow the contract`, async ({ page }) => {
    await inside(page, family);
    await page.goto(`/familia/${NORA}`);
    await expect(page.getByRole("heading", { name: "Sus datos" })).toBeVisible();
    expect(problemsWith("FamilyDataChanges", await changes(page, NORA))).toEqual([]);
    expect(problemsWith("ChildRecord", await call(page, "GET", `/v1/family/children/${NORA}`))).toEqual([]);
  });
}
