import { expect, test, type Page } from "@playwright/test";
import { ACTIVITY, chooseFilter, choices, DAY, enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, filter, open, recordRequests, setDay, simulate, watchForLeaks } from "./helpers";

// Package 12, from the kraal's side: what is organized, who goes and what each one lacks.

const main = (page: Page) => page.locator("main");
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const button = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const block = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const alert = (page: Page) => main(page).getByRole("alert").filter({ hasText: /\S/ });
const field = (page: Page, name: string) => main(page).getByLabel(name, { exact: true });
const confirm = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true }).click();
const goTo = (page: Page, name: string) => page.getByRole("navigation", { name: "Ruta" }).getByRole("link", { name }).click();

async function visit(page: Page, path: string, persona?: Parameters<typeof simulate>[1]["persona"]) {
  await setDay(page, DAY);
  if (persona) await simulate(page, { persona });
  await page.goto(path);
}

test.describe("the list", () => {
  test("by date, with the one thing that matters of each", async ({ page }) => {
    await open(page, "actividades");
    const rows = page.getByRole("row");
    // Ten and the header.
    await expect(rows).toHaveCount(11);
    await expect(rows.nth(3)).toContainText(/14.*Acampada de otoño.*Salida, Manada y Tropa.*Hasta el mar 10 nov.*28 de 40.*6 firmas por llegar/);
    await expect(row(page, "Ruta de los molinos")).toContainText(/3 en espera.*Plaza por ofrecer/);
    await expect(row(page, "Rastrillo solidario")).toContainText("Cancelada");
    await expect(row(page, "Acampada de patrullas")).toHaveCount(0);
  });

  test("searching, one section, and the drafts and the past ones apart", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "actividades");
    await page.getByRole("searchbox", { name: "Buscar una actividad" }).fill("ACAMPADA");
    await expect(page.getByRole("row")).toHaveCount(2);
    await page.getByRole("searchbox").fill("zzz");
    await expect(page.getByText("No hay ninguna así")).toBeVisible();
    await page.getByRole("searchbox").fill("");
    await chooseFilter(page, "Sección", "Tropa");
    await expect(row(page, "Visita al planetario")).toHaveCount(0);
    // What is for everybody is also theirs.
    await expect(row(page, "Fiesta de invierno")).toBeVisible();
    await chooseFilter(page, "Actividades", "Borradores");
    await expect(row(page, "Acampada de patrullas")).toContainText("Borrador");
    expect(count(/GET .*activities$/)).toBe(1);
    await chooseFilter(page, "Actividades", "Pasadas");
    await expect(row(page, "Salida de inicio de ronda")).toBeVisible();
    expect(count(/GET .*activities$/)).toBe(2);
  });

  test("whoever does not prepare them has neither the drafts nor the button", async ({ page }) => {
    await visit(page, "/actividades", "scouter");
    await expect(row(page, "Acampada de otoño")).toBeVisible();
    await expect(row(page, "Visita al planetario")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Nueva actividad" })).toHaveCount(0);
    await filter(page, "Actividades").click();
    await expect(choices(page, "Actividades")).toHaveCount(2);
  });

  test("whoever has no activities is told so", async ({ page }) => {
    await visit(page, "/actividades", "treasurer");
    await expect(alert(page)).toContainText("Tu cargo no permite hacer esto.");
    await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Actividades" })).toHaveCount(0);
  });

  test("with an error, asking again", async ({ page }) => {
    await simulate(page, { scenario: "error" });
    await visit(page, "/actividades");
    await expect(alert(page)).toContainText("No hemos podido cargarlo");
  });
});

test.describe("one of them", () => {
  test("who goes, first whoever lacks something, and each one leads to their record", async ({ page }) => {
    await open(page, "actividad");
    await expect(main(page)).toContainText(/28 de 40.*22 de 28.*Quedan 5 días/s);
    await expect(page.getByRole("row").nth(1)).toContainText(/Iker Prieto.*Falta la firma.*por el kraal/);
    await button(page, /^Sin firmar/).click();
    await expect(page.getByRole("row")).toHaveCount(7);
    await chooseFilter(page, "Sección", "Manada");
    await expect(page.getByRole("row")).toHaveCount(4);
    await page.getByRole("searchbox", { name: "Buscar por nombre" }).fill("zzz");
    await expect(page.getByText("Nadie así")).toBeVisible();
    await page.getByRole("searchbox").fill("");
    await chooseFilter(page, "Sección", "Todas");
    await row(page, "Iker Prieto").getByRole("link").first().click();
    await expect(page).toHaveURL(/\/censo\/0193/);
    await expect(heading(page, "Iker Prieto")).toBeVisible();
  });

  test("reminding is done once, and then the button is gone", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "actividad");
    await button(page, "Recordar a 5 familias").click();
    await expect(page.getByText("Hemos recordado a 5 familias que falta su firma en «Acampada de otoño». Mañana podrás volver a hacerlo.")).toBeVisible();
    await expect(button(page, /^Recordar/)).toHaveCount(0);
    expect(count(/POST .*remind$/)).toBe(1);
  });

  test("whether there is a health record is only for whoever can open it, and never in the table", async ({ page }) => {
    await open(page, "actividad");
    await expect(block(page, "Fichas de salud")).toContainText("25 de 28");
    await expect(page.getByRole("table")).not.toContainText(/salud/i);
    await simulate(page, { persona: "secretary" });
    await page.reload();
    await expect(row(page, "Iker Prieto")).toBeVisible();
    await expect(page.getByText("Fichas de salud")).toHaveCount(0);
  });

  test("who lacks the health record leaves no trace in the browser", async ({ page }) => {
    const leaks = watchForLeaks(page, /Lola|Vidal|Eric|Puig|Daniela|missing/);
    await open(page, "actividad");
    await expect(block(page, "Fichas de salud")).toContainText("Lola Vidal");
    expect(await leaks()).toEqual([]);
  });

  test("a scouter sees theirs, with the totals of all, and changes nothing", async ({ page }) => {
    await open(page, "actividad-monitor");
    await expect(main(page)).toContainText("28 de 40");
    await expect(page.getByText("14 educandos de Tropa. Los totales son de toda la actividad.")).toBeVisible();
    for (const name of ["Cambiar plazas", "Cancelar la actividad", /^Recordar/]) await expect(button(page, name)).toHaveCount(0);
    await expect(main(page).getByRole("link", { name: "Editar" })).toHaveCount(0);
  });

  test("signing somebody up on the spot", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "actividad-monitor");
    await page.getByRole("button", { name: "Inscribir" }).click();
    await expect(dialog(page)).toContainText("Inscribir a alguien de Tropa");
    await dialog(page).getByRole("button", { name: "Inscribir" }).dblclick();
    await expect(page.getByText("Lucía Herrero tiene la plaza guardada. Falta la firma de su familia.")).toBeVisible();
    await expect(row(page, "Lucía Herrero")).toContainText("Falta la firma");
    await expect(main(page)).toContainText("29 de 40");
    expect(count(/POST .*signups$/)).toBe(1);
  });

  test("if the last place has just gone, it is said and seen", async ({ page }) => {
    await open(page, "actividad-monitor");
    await simulate(page, { scenario: "overtaken" });
    await page.getByRole("button", { name: "Inscribir" }).click();
    await confirm(page, "Inscribir");
    await expect(dialog(page)).toContainText("No queda ninguna plaza libre.");
    await confirm(page, "Seguir");
    await expect(dialog(page)).toHaveCount(0);
  });

  test("a free place is offered to whoever is chosen, and then there is no other", async ({ page }) => {
    await open(page, "actividad-espera");
    const line = block(page, "Lista de espera");
    await expect(line).toContainText("Hay 1 plaza libre. Elige a quién ofrecerla.");
    await line.getByRole("button", { name: "Ofrecer plaza a Gael Ortega" }).click();
    await expect(dialog(page)).toContainText("tendrá 48 horas");
    await confirm(page, "Ofrecer plaza");
    await expect(page.getByText("Plaza ofrecida a Gael Ortega. Su familia tiene 48 horas para contestar.")).toBeVisible();
    await expect(line).toContainText("Ofrecida hasta el sáb 7 nov");
    await expect(line.getByRole("button")).toHaveCount(0);
  });

  test("whoever waited may have left meanwhile", async ({ page }) => {
    await open(page, "actividad-espera");
    await simulate(page, { scenario: "overtaken" });
    await page.getByRole("button", { name: "Ofrecer plaza a Nora Molina" }).click();
    await confirm(page, "Ofrecer plaza");
    await expect(dialog(page)).toContainText("Esa inscripción ha cambiado mientras tanto");
    await confirm(page, "Seguir");
    await expect(block(page, "Lista de espera")).toContainText("2 personas");
  });

  test("the places: never fewer than taken, and what follows is said before", async ({ page }) => {
    await open(page, "actividad");
    await button(page, "Cambiar plazas").click();
    const places = dialog(page).getByLabel("Plazas");
    for (const [written, text] of [["27", "Ya hay 28 ocupadas u ofrecidas"], ["mil", "Pon un número entre 1 y 1000"]] as const) {
      await places.fill(written);
      await confirm(page, "Guardar plazas");
      await expect(dialog(page).getByRole("alert").filter({ hasText: text })).toBeVisible();
      await expect(places).toBeFocused();
    }
    await places.fill("");
    await expect(dialog(page)).toContainText("No habrá límite de plazas.");
    await places.fill("45");
    await expect(dialog(page)).toContainText("Quedarán 17 libres.");
    await confirm(page, "Guardar plazas");
    await expect(page.getByText("Ahora hay 45 plazas.")).toBeVisible();
    await expect(main(page)).toContainText("28 de 45");
  });

  test("cancelling says what follows, and afterwards nothing can be changed", async ({ page }) => {
    await open(page, "actividad");
    await button(page, "Cancelar la actividad").click();
    await expect(dialog(page).getByRole("listitem")).toHaveText([/recibirán un aviso/, "Se quedan sin plaza 28 educandos.", /no devuelve dinero/]);
    await confirm(page, "No cancelar");
    await expect(dialog(page)).toHaveCount(0);
    await button(page, "Cancelar la actividad").click();
    await confirm(page, "Cancelar la actividad");
    await expect(page.getByText("Actividad cancelada. Hemos avisado a las familias.")).toBeVisible();
    await expect(page.getByText(/^Cancelada el jue 5 nov\./)).toBeVisible();
    await expect(button(page, "Cancelar la actividad")).toHaveCount(0);
    await page.goto(`/actividades/${ACTIVITY.outing}/editar`);
    await expect(page.getByText("Esta actividad ya no admite cambios.")).toBeVisible();
  });

  test("a past one is only looked at, and a council is only the kraal's", async ({ page }) => {
    await visit(page, `/actividades/${ACTIVITY.past}`);
    await expect(page.getByText("Ya ha pasado")).toBeVisible();
    await expect(button(page, "Cancelar la actividad")).toHaveCount(0);
    await page.goto(`/actividades/${ACTIVITY.council}`);
    await expect(main(page)).toContainText("Solo el kraal");
  });
});

test.describe("writing them", () => {
  async function fill(page: Page) {
    await main(page).getByRole("checkbox", { name: "Tropa" }).click();
    await field(page, "Nombre").fill("Ruta nocturna");
    await field(page, "Empieza").fill("2026-11-20");
    await field(page, "Lugar").fill("Pinar del Rey");
  }

  test("what is missing, one at a time and where it is", async ({ page }) => {
    await open(page, "actividad-nueva");
    const publish = button(page, "Publicar");
    await publish.click();
    await expect(alert(page)).toHaveText("Marca al menos una sección.");
    await main(page).getByRole("checkbox", { name: "Tropa" }).click();
    await publish.click();
    await expect(alert(page)).toHaveText("Escribe el nombre.");
    await expect(field(page, "Nombre")).toBeFocused();
    await field(page, "Nombre").fill("Ruta nocturna");
    await field(page, "Empieza").fill("2026-11-04");
    await expect(field(page, "Termina")).toHaveValue("2026-11-04");
    await publish.click();
    await expect(alert(page)).toHaveText("Escribe el lugar: sale en la autorización que firman las familias.");
    await field(page, "Lugar").fill("Pinar");
    await publish.click();
    await expect(alert(page)).toHaveText("Ese día ya ha pasado. Pon hoy o uno posterior.");
    await expect(field(page, "Termina")).toBeFocused();
  });

  test("from nothing to published, seen as the families will", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "actividad-nueva");
    const preview = block(page, "Así lo verán las familias");
    await preview.getByText("La autorización", { exact: true }).click();
    await expect(preview).toContainText("Para leerla hacen falta el nombre, la fecha y el lugar.");
    await fill(page);
    await expect(preview).toContainText("en la actividad «Ruta nocturna»");
    await field(page, "Plazas").fill("20");
    await field(page, "Precio por persona, en euros").fill("4,50");
    await button(page, "La ofrece la coordinación").or(main(page).getByRole("radio", { name: "La ofrece la coordinación" })).click();
    await preview.getByText("La actividad", { exact: true }).click();
    await expect(preview).toContainText(/Ruta nocturna.*Vie 20 nov.*Salida de Tropa.*4,50.*Quedan 20/s);
    await button(page, "Publicar").click();
    await expect(dialog(page)).toContainText("La verán las familias de Tropa y les llegará un aviso para inscribirse.");
    expect(count(/POST .*activities$/)).toBe(0);
    await dialog(page).getByRole("button", { name: "Publicar" }).dblclick();
    await expect(page).toHaveURL(/\/actividades\/[0-9a-f-]{36}$/);
    await expect(heading(page, "Ruta nocturna")).toBeVisible();
    await expect(page.getByText("Todavía no hay nadie")).toBeVisible();
    expect(count(/POST .*activities$/)).toBe(1);
    expect(count(/POST .*publish$/)).toBe(1);
  });

  test("a draft stays here to go on, and can be discarded", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "actividad-nueva");
    await fill(page);
    await button(page, "Guardar borrador").click();
    await expect(page.getByText("Borrador guardado. Solo lo ve quien puede publicarlo.")).toBeVisible();
    await expect(page).toHaveURL(/\/editar$/);
    await field(page, "Nombre").fill("Ruta de noche");
    await button(page, "Guardar borrador").click();
    await expect(page.getByText("Borrador guardado.")).toBeVisible();
    await expect.poll(() => count(/PUT .*activities\//)).toBe(1);
    expect(count(/POST .*activities$/)).toBe(1);
    await page.reload();
    await expect(field(page, "Nombre")).toHaveValue("Ruta de noche");
    await button(page, "Descartar el borrador").click();
    await expect(dialog(page)).toContainText("¿Descartar «Ruta de noche»?");
    await confirm(page, "Descartar el borrador");
    await expect(page).toHaveURL(/\/actividades$/);
    await chooseFilter(page, "Actividades", "Borradores");
    await expect(row(page, "Acampada de patrullas")).toBeVisible();
    await expect(row(page, "Ruta de noche")).toHaveCount(0);
  });

  test("what was half-written is still there on coming back, and can be thrown away", async ({ page }) => {
    await open(page, "actividad-nueva");
    await field(page, "Nombre").fill("A medias");
    await goTo(page, "Actividades");
    await page.getByRole("link", { name: "Nueva actividad" }).click();
    await expect(field(page, "Nombre")).toHaveValue("A medias");
    await button(page, "Descartarlo").click();
    await expect(field(page, "Nombre")).toHaveValue("");
    expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain("A medias");
  });

  test("changing what is signed is said before saving, and the title is not that", async ({ page }) => {
    await open(page, "actividad-editar");
    await expect(page.getByText("Esto ya no se cambia, porque está publicada.")).toBeVisible();
    await button(page, "Guardar cambios").click();
    await expect(page.getByText("No has cambiado nada.")).toBeVisible();
    await field(page, "Nombre").fill("Acampada del pinar");
    await field(page, "Lugar").fill("Otro refugio");
    await expect(page.getByText(/las 22 firmas que ya tienes dejan de valer/)).toBeVisible();
    await button(page, "Guardar y pedir las firmas").click();
    await expect(heading(page, "Acampada del pinar")).toBeVisible();
    await expect(page.getByText(/^Faltan 28 firmas/)).toBeVisible();
    await expect(main(page)).toContainText("28 de 40");
  });

  test("saving before the page knows about the signatures does not go through unsaid", async ({ page }) => {
    const count = recordRequests(page);
    await open(page, "actividad-editar");
    await field(page, "Lugar").fill("Otro refugio");
    await button(page, "Guardar cambios").click();
    await expect(page.getByText(/las 22 firmas que ya tienes dejan de valer/)).toBeVisible();
    expect(count(/PUT /)).toBe(0);
    await button(page, "Guardar y pedir las firmas").click();
    await expect(page.getByText(/^Faltan 28 firmas/)).toBeVisible();
  });

  test("overtaken by somebody else: what was written stays", async ({ page }) => {
    await open(page, "actividad-editar");
    await field(page, "Nombre").fill("Acampada del pinar");
    await simulate(page, { scenario: "overtaken" });
    await button(page, "Guardar cambios").click();
    await expect(alert(page)).toContainText("Otra persona del kraal ha cambiado esta actividad mientras la editabas.");
    await simulate(page, { scenario: "normal" });
    await button(page, "Seguir").click();
    await expect(field(page, "Nombre")).toHaveValue("Acampada del pinar");
    await button(page, "Guardar cambios").click();
    await expect(heading(page, "Acampada del pinar")).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Editar" })).toBeVisible();
  });

  test("the sections: one by one or all at once, and never both things", async ({ page }) => {
    await open(page, "actividad-nueva");
    const section = (name: string) => main(page).getByRole("checkbox", { name, exact: true });
    const each = ["Castores", "Manada", "Tropa", "Clan"].map(section);
    const all = section("Todas las secciones");
    await expect(all).not.toBeChecked();
    await section("Tropa").click();
    await expect(all).toHaveAttribute("aria-checked", "mixed");
    await all.click();
    for (const one of [all, ...each]) await expect(one).toBeChecked();
    await section("Clan").click();
    await expect(all).toHaveAttribute("aria-checked", "mixed");
    await expect(section("Manada")).toBeChecked();
    await expect(section("Clan")).not.toBeChecked();
    await section("Clan").click();
    await expect(all).toBeChecked();
    await all.click();
    for (const one of [all, ...each]) await expect(one).not.toBeChecked();
  });

  test("a meeting asks for no sign-ups, and a council shows the families nothing", async ({ page }) => {
    await open(page, "actividad-nueva");
    const choose = (name: string) => field(page, "Tipo").selectOption({ label: name });
    await choose("Reunión");
    await expect(main(page).getByRole("checkbox", { name: /tienen que inscribirse/ })).not.toBeChecked();
    await choose("Consejo");
    await expect(main(page).getByRole("checkbox", { name: /tienen que inscribirse/ })).toHaveCount(0);
    await expect(page.getByText("Las familias no verán nada de esto.")).toBeVisible();
  });

  test("whoever coordinates one section has it chosen, and whoever prepares nothing cannot write", async ({ page }) => {
    await visit(page, "/actividades/nueva", "section-coordinator");
    await expect(field(page, "Nombre")).toBeVisible();
    await expect(main(page).getByRole("checkbox", { name: "Tropa" })).toHaveCount(0);
    for (const path of ["/actividades/nueva", `/actividades/${ACTIVITY.outing}/editar`]) {
      await simulate(page, { persona: "scouter" });
      await page.goto(path);
      await expect(alert(page)).toContainText("Tu cargo no permite hacer esto.");
      await expect(field(page, "Nombre")).toHaveCount(0);
    }
  });
});

for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  test(`what is decided on top, on a desktop and a phone · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [size, width] of [["escritorio", 1440], ["360", 360]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "actividad");
      for (const [name, picture] of [["Cambiar plazas", "plazas"], ["Cancelar la actividad", "cancelar"]] as const) {
        await button(page, name).click();
        await expect(dialog(page)).toBeVisible();
        await expectNoAxeProblems(page);
        await expect(page).toHaveScreenshot(`actividad-${picture}-${size}-${theme}.png`);
        await page.keyboard.press("Escape");
        await expect(dialog(page)).toHaveCount(0);
      }
    }
  });
}

test("the dialogs fit with the text at 200 % on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page, "actividad");
  await enlargeText(page);
  await button(page, "Cancelar la actividad").click();
  await dialog(page).getByRole("button", { name: "Cancelar la actividad" }).scrollIntoViewIfNeeded();
  await expectNoSidewaysScroll(page);
});

test("with the keyboard alone: from the list to changing the places and back", async ({ page }) => {
  await open(page, "actividades");
  await row(page, "Acampada de otoño").getByRole("link").first().focus();
  await page.keyboard.press("Enter");
  await button(page, "Cambiar plazas").focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button(page, "Cambiar plazas")).toBeFocused();
});
