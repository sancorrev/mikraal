import { expect, test, type Page } from "@playwright/test";
import { ANNOUNCEMENT, chooseFilter, DAY, expectNoAxeProblems, open, recordRequests, setDay, simulate } from "./helpers";

// Package 11: the board, what the sections send and the mailbox the group's mails leave from.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const press = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true }).click();
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).click();
const fill = (page: Page, label: string, text: string) => main(page).getByLabel(label, { exact: true }).fill(text);
const title = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
const PNG = { name: "Mapa.png", mimeType: "image/png", buffer: Buffer.from("made up") };

test.describe("the board", () => {
  test("what is coming first, and only what is looked for", async ({ page }) => {
    await open(page, "tablon");
    await expect(page.getByRole("row").nth(1)).toContainText(/9.*Reunión del campamento de Navidad.*Manada.*Borrador/);
    await expect(row(page, "Festival de Navidad")).toContainText("Programado");
    await chooseFilter(page, "Estado", "Programados");
    await expect(page.getByText("1 anuncio", { exact: true })).toBeVisible();
    await chooseFilter(page, "Estado", "Retirados");
    await expect(page.getByText("Ningún anuncio coincide")).toBeVisible();
    await chooseFilter(page, "Estado", "Todos");
    await chooseFilter(page, "Sección", "Castores");
    // What is for everybody is for them too.
    await expect(page.getByText("3 anuncios", { exact: true })).toBeVisible();
  });

  test("writing one: what is missing, a file, whom it reaches and out", async ({ page }) => {
    await open(page, "anuncio-nuevo");
    await press(page, "Revisar y publicar");
    await expect(main(page)).toContainText("Escribe el título.");
    await expect(main(page).getByLabel("Título")).toBeFocused();
    await fill(page, "Título", "Excursión a la sierra");
    await fill(page, "Día", "2026-11-21");
    await fill(page, "Texto", "Salimos a las nueve.");
    await main(page).locator("input[type=file]").setInputFiles(PNG);
    await expect(main(page).getByRole("button", { name: "Quitar Mapa.png" })).toBeVisible();
    // What was being written while it was sent is still there.
    await expect(main(page).getByLabel("Texto", { exact: true })).toHaveValue("Salimos a las nueve.");
    await press(page, "Revisar y publicar");
    await expect(main(page)).toContainText("Marca al menos una sección.");
    await main(page).getByRole("checkbox", { name: "Tropa" }).click();
    await main(page).getByRole("checkbox", { name: "Pedir que confirmen que lo han leído" }).click();
    await expectNoAxeProblems(page);
    await press(page, "Revisar y publicar");
    await expect(dialog(page)).toContainText("Llegará a 38 personas de 28 familias. Es para Tropa.");
    await expect(dialog(page)).toContainText("Sin nadie que reciba avisos: 2 educandos.");
    await expectNoAxeProblems(page);
    await confirm(page, "Publicar ahora");
    await title(page, "Excursión a la sierra");
    await expect(main(page)).toContainText(/Mapa\.png.*Han confirmado que lo han leído.*Nadie todavía/);
    await expect(main(page)).toContainText(/Publicado\s*Hoy, 11:00, por Marta Ibáñez/);
  });

  test("leaving it for another day, and changing when", async ({ page }) => {
    await open(page, "anuncio-borrador");
    await expect(main(page)).toContainText("Nadie lo ve todavía. Al publicarlo llegará a 19 familias.");
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await dialog(page).getByRole("radio", { name: "Otro día" }).or(dialog(page).getByRole("button", { name: "Otro día" })).click();
    await confirm(page, "Programar");
    await expect(dialog(page)).toContainText("Pon el día y la hora.");
    await dialog(page).getByLabel("Día").fill("2026-11-20");
    await confirm(page, "Programar");
    await expect(dialog(page)).toContainText("Tiene que salir, como muy tarde, el día del anuncio.");
    await dialog(page).getByLabel("Día").fill("2026-11-07");
    await confirm(page, "Programar");
    await expect(page.getByText("Programado. Saldrá sáb 7 nov, 9:00.")).toBeVisible();
    await page.getByRole("button", { name: "Cambiar cuándo sale" }).click();
    await dialog(page).getByLabel("Hora del grupo").fill("18:30");
    await confirm(page, "Programar");
    await expect(main(page)).toContainText(/Se publica\s*sáb 7 nov, 18:30/);
  });

  test("a file that cannot be attached says why and loses nothing", async ({ page }) => {
    await open(page, "anuncio-nuevo");
    await fill(page, "Título", "Con adjuntos");
    await main(page).locator("input[type=file]").setInputFiles({ ...PNG, name: "notas.txt", mimeType: "text/plain" });
    await expect(main(page).getByRole("alert")).toHaveText("Solo se pueden adjuntar archivos PDF, JPG o PNG.");
    await expect(main(page).getByLabel("Título")).toHaveValue("Con adjuntos");
  });

  test("what was being written is still there when coming back", async ({ page }) => {
    await open(page, "anuncio-nuevo");
    await fill(page, "Título", "A medias");
    await page.getByRole("navigation", { name: "Ruta" }).getByRole("link", { name: "Comunicación" }).click();
    await page.getByRole("link", { name: "Nuevo anuncio" }).click();
    await expect(main(page).getByLabel("Título")).toHaveValue("A medias");
    await press(page, "Descartarlo");
    await expect(main(page).getByLabel("Título")).toHaveValue("");
  });

  test("correcting a published one: whom it is for stays, and nobody is told again", async ({ page }) => {
    await open(page, "anuncio-editar");
    await expect(main(page).getByRole("checkbox")).toHaveCount(0);
    await expect(main(page)).toContainText("las familias lo ven corregido, pero no reciben otro aviso");
    await fill(page, "Lugar (opcional)", "Plaza Mayor");
    await press(page, "Guardar cambios");
    await title(page, "Acampada de otoño");
    await expect(main(page)).toContainText("Plaza Mayor");
    await expect(main(page)).toContainText("Hoy, 8:42. Antes del último cambio");
  });

  test("if a colleague has changed it, what was written stays", async ({ page }) => {
    await open(page, "anuncio-editar");
    await fill(page, "Título", "Acampada");
    await simulate(page, { scenario: "overtaken" });
    await press(page, "Guardar cambios");
    await expect(main(page).getByRole("alert")).toContainText("Otra persona del kraal ha cambiado este anuncio");
    await press(page, "Seguir");
    await expect(main(page).getByLabel("Lugar (opcional)")).toHaveValue("Parque del Acueducto");
    await expect(main(page).getByLabel("Título")).toHaveValue("Acampada");
    await press(page, "Guardar cambios");
    await title(page, "Acampada");
  });

  test("who has confirmed it, its files, and taking it down", async ({ page }) => {
    await open(page, "anuncio");
    await expect(main(page)).toContainText(/49\s*personas lo han leído/);
    await expect(main(page)).toContainText(/Enviado a\s*68 personas de 47 familias/);
    await press(page, "Ver los 8");
    await expect(main(page)).toContainText("Raquel Oliva Díaz");
    await press(page, "Ver Cómo llegar");
    await expect(page.getByRole("img", { name: "Imagen de Cómo llegar" })).toBeVisible();
    await expectNoAxeProblems(page);
    await press(page, "Retirar del tablón");
    await expect(dialog(page)).toContainText("No se puede deshacer");
    await confirm(page, "Retirar del tablón");
    await expect(page.getByText("Anuncio retirado. Las familias ya no lo ven.")).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Editar" })).toHaveCount(0);
    await page.goto(`/comunicacion/anuncios/${ANNOUNCEMENT.camp}/editar`);
    await expect(main(page)).toContainText("El anuncio está retirado");
  });
});

test.describe("the notices of a section", () => {
  test("sending one: whom it reaches, and that there is no way back", async ({ page }) => {
    await open(page, "aviso-nuevo");
    await press(page, "Enviar a 28 familias");
    await expect(main(page)).toContainText("Escribe el aviso.");
    await fill(page, "Aviso", "El sábado, a las diez.");
    await press(page, "Enviar a 28 familias");
    await expect(dialog(page)).toContainText("Lo recibirán ahora mismo 38 personas. Después no se puede cambiar ni retirar.");
    await expectNoAxeProblems(page);
    await confirm(page, "Enviar aviso");
    await title(page, "Aviso de Tropa");
    await expect(main(page)).toContainText(/0 de 38.*Enviándose\s*38/);
    await expect(main(page)).toContainText(/Nuria Pardo\s*Hoy, 11:00\s*El sábado, a las diez\./);
  });

  test("the group's coordination reads them and sends none", async ({ page }) => {
    await open(page, "tablon");
    await chooseFilter(page, "Ver", "Avisos de sección");
    await expect(row(page, "Traed el sábado")).toContainText(/Alba Morales.*35 de 38/);
    await expect(page.getByRole("link", { name: "Enviar aviso" })).toHaveCount(0);
    await page.goto("/comunicacion/avisos/nuevo");
    await expect(main(page)).toContainText("Tu cargo no permite hacer esto");
  });

  test("each position, only what is theirs", async ({ page }) => {
    await setDay(page, DAY);
    await simulate(page, { persona: "scouter" });
    await page.goto("/comunicacion");
    await expect(page.getByText("3 avisos", { exact: true })).toBeVisible();
    await expect(main(page).getByRole("button", { name: /^Ver/ })).toHaveCount(0);
    await simulate(page, { persona: "secretary" });
    const count = recordRequests(page);
    await page.goto("/comunicacion/avisos");
    await expect(main(page)).toContainText("Tu cargo no permite hacer esto");
    expect(count(/kraal\/notices/)).toBe(0);
    // Whoever coordinates a section writes for it, without choosing.
    await simulate(page, { persona: "section-coordinator" });
    await page.goto("/comunicacion");
    await expect(page.getByText("El tablón está vacío")).toBeVisible();
    await page.getByRole("link", { name: "Nuevo anuncio" }).click();
    await expect(main(page)).toContainText(/Para quién\s*Tropa/);
  });
});

test.describe("the group's mailbox", () => {
  test("connecting it: what the provider sends back does not stay in the address", async ({ page }) => {
    await open(page, "ajustes");
    await press(page, "Conectar con Google");
    await expect(page.getByText("Los correos a las familias saldrán desde ahora de familias@brezo214.example.")).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
    await expectNoAxeProblems(page);
    await page.getByRole("link", { name: "Volver a los ajustes" }).click();
    await expect(main(page)).toContainText(/familias@brezo214\.example/);
    await press(page, "Desconectar");
    await confirm(page, "Desconectar");
    await expect(page.getByText("Correo desconectado. Los mensajes salen de la dirección de mikraal.")).toBeVisible();
    await expect(main(page).getByRole("button", { name: "Conectar con Microsoft" })).toBeVisible();
  });

  test("saying no, or coming back late, changes nothing", async ({ page }) => {
    await page.goto("/ajustes/correo?error=access_denied&state=x");
    await expect(page.getByText("El proveedor no ha dado el permiso para enviar. No ha cambiado nada.")).toBeVisible();
    await page.goto("/ajustes/correo?code=old&state=old");
    await expect(page.getByText("La conexión del correo ha caducado. Empieza otra vez.")).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
  });

  test("when the account stops working, it says so and how to put it right", async ({ page }) => {
    await page.route("**/v1/kraal/email-account", (route) => route.fulfill({ json: { status: "disconnected", provider: "google", disconnectedAt: "2026-11-03T10:00:00Z", providers: ["google"] } }));
    await page.goto("/ajustes");
    await expect(main(page)).toContainText("Google ha dejado de aceptar la cuenta");
    await expect(main(page)).toContainText("Desde el 3 nov 2026, los correos salen de la dirección de mikraal.");
    await expect(main(page).getByRole("button", { name: "Volver a conectar con Google" })).toBeVisible();
  });
});
