import { expect, test, type Page } from "@playwright/test";
import type { FamilyActivity, Signup } from "../lib/activities/types";
import { recordRequests, setScenario } from "./account-helpers";
import { problemsWith } from "./contract";
import { activityAt, call, CHRISTMAS, inside, MARIO, meanwhile, NORA, noViolations, OUTING, PLANETARIUM, ROUTE, SALE, SOFIA_PRIETO, TROOP_MEETING, writtenDown } from "./inside-helpers";

// 35 to 38: the calendar, an activity, signing up and the link. The people and what they write are invented.

const NOW = "2026-11-05T19:30:00+01:00";
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const person = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true });
const seen = (page: Page, id: string) => call<FamilyActivity>(page, "GET", `/v1/family/activities/${id}`);
const signupOf = async (page: Page, id: string, memberId: string) => (await seen(page, id)).members.find((m) => m.id === memberId)?.signup;
const sentTo = (sent: { url: string; body: string }[], end: string) => sent.filter((r) => r.url.endsWith(end)).map((r) => JSON.parse(r.body || "null"));

test.use({ locale: "es-ES", timezoneId: "Europe/Madrid" });
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(NOW)));

test("the invented answers are as the contract says", async ({ page }) => {
  await inside(page, "actividades");
  // Coming in is what chooses the only group.
  await page.goto("/calendario");
  await expect(title(page, "Calendario")).toBeVisible();
  const calendar = await call<{ activities: { id: string }[] }>(page, "GET", "/v1/family/calendar?from=2026-11-05&to=2027-11-05");
  expect(problemsWith("FamilyCalendar", calendar)).toEqual([]);
  expect(calendar.activities).toHaveLength(9);
  for (const { id } of calendar.activities) expect(problemsWith("FamilyActivity", await seen(page, id))).toEqual([]);
  expect(problemsWith("ActivityAuthorization", await call(page, "GET", `/v1/family/activities/${OUTING}/authorization?memberId=${NORA}`))).toEqual([]);
  expect(problemsWith("FamilyHome", await call(page, "GET", "/v1/family/home"))).toEqual([]);
  expect(problemsWith("CalendarLink", await call(page, "GET", "/v1/family/calendar-link"))).toEqual([]);
  expect(problemsWith("NewCalendarLink", await call(page, "POST", "/v1/family/calendar-link"))).toEqual([]);
});

test.describe("the calendar", () => {
  test("from the home, by person, and the month keeps whom it was about", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto("/inicio");
    await link(page, "Ver el calendario").click();
    await expect(title(page, "Calendario")).toBeVisible();
    await expect(link(page, /Reunión de Tropa/)).toBeVisible();
    await page.getByRole("radio", { name: "Mario" }).click();
    await expect(link(page, /Reunión de Tropa/)).toHaveCount(0);
    await expect(link(page, /Visita al planetario/)).toBeVisible();
    await link(page, "Ver el mes").click();
    await expect(page.getByRole("radio", { name: "Mario" })).toBeChecked();
    await button(page, /^14 de noviembre/).click();
    await expect(page.getByRole("heading", { name: "Sábado 14" })).toBeVisible();
    await link(page, /Acampada de otoño/).click();
    await expect(title(page, "Acampada de otoño")).toBeVisible();
    // Back where it was, on the same day and with the same person.
    await link(page, "Volver a Calendario").click();
    await expect(page.getByRole("heading", { name: "Sábado 14" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Mario" })).toBeChecked();
    await link(page, "Ver la lista").click();
    await expect(page.getByRole("radio", { name: "Mario" })).toBeChecked();
  });

  test("another month, with the keyboard, says what each day has", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto("/calendario/mes");
    await button(page, "Diciembre").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Diciembre" })).toBeVisible();
    await button(page, /^26 de diciembre.*4 días/).focus();
    await page.keyboard.press("Space");
    await expect(button(page, /^26 de diciembre/)).toHaveAttribute("aria-pressed", "true");
    await expect(link(page, /Campamento de Navidad/)).toBeVisible();
    await noViolations(page);
  });

  test("an address that is not a day, or somebody who is not mine, opens it as usual", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto("/calendario/mes?dia=2026-02-30&persona=javascript:alert(1)");
    await expect(page.getByRole("heading", { name: "Noviembre" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Todos" })).toBeChecked();
    await expect(page.getByRole("heading", { name: "Sábado 7" })).toBeVisible();
  });

  test("if one person's could not load, nobody else's is shown under their name", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto("/calendario");
    await expect(link(page, /Reunión de Tropa/)).toBeVisible();
    await setScenario(page, "error");
    await page.getByRole("radio", { name: "Mario" }).click();
    await expect(button(page, "Volver a cargar")).toBeVisible();
    await expect(link(page, /Reunión de Tropa/)).toHaveCount(0);
    await setScenario(page, "normal");
    await button(page, "Volver a cargar").click();
    await expect(link(page, /Reunión de Manada/)).toBeVisible();
  });

  test("the home does not wait for it, says it if it fails, and hides it if there is nothing", async ({ page }) => {
    await inside(page, "actividades");
    await page.route("**/v1/family/calendar?**", (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
    await page.goto("/inicio");
    await expect(title(page, "Hola, Carla")).toBeVisible();
    await expect(page.getByRole("heading", { name: /^No han cargado las actividades/ })).toBeVisible();
    await page.unroute("**/v1/family/calendar?**");
    await button(page, "Volver a cargar").click();
    await expect(page.getByRole("heading", { name: "Lo próximo" })).toBeVisible();
    await call(page, "POST", "/v1/dev/family", { family: "actividades-vacio" });
    await page.goto("/inicio");
    await expect(title(page, "Hola, Carla")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "Lo próximo" })).toHaveCount(0);
  });
});

test.describe("signing up", () => {
  test("two children, chosen one by one, with one signature and one request", async ({ page }) => {
    await inside(page, "actividades");
    const sent = recordRequests(page);
    await page.goto(activityAt(OUTING));
    await link(page, "Inscribir").click();
    await expect(person(page, "Nora")).not.toBeChecked();
    await expect(person(page, "Mario")).not.toBeChecked();
    await expect(button(page, "Marca quién va")).toBeDisabled();
    await person(page, "Nora").click();
    await expect(button(page, "Firmar por Nora")).toBeVisible();
    await expect(page.getByText("Total por Nora")).toBeVisible();
    await person(page, "Mario").click();
    await expect(page.getByText("36 €")).toBeVisible();
    await button(page, "Firmar por Nora y Mario").dblclick();
    await expect(title(page, "Ya tienen plaza")).toBeFocused();
    const bodies = sentTo(sent, "/signups");
    expect(bodies).toHaveLength(1);
    expect(problemsWith("NewActivitySignups", bodies[0])).toEqual([]);
    expect(bodies[0].items.map((i: { memberId: string }) => i.memberId)).toEqual([NORA, MARIO]);
    await button(page, "Ver la actividad").click();
    await expect(page.getByText("Tiene plaza")).toHaveCount(2);
    // Going back does not open the signature again.
    await link(page, "Volver a Calendario").click();
    await expect(link(page, /Acampada de otoño.*Nora y Mario tienen plaza/)).toBeVisible();
  });

  test("if the answer is lost, pressing again sends the same and nobody is in twice", async ({ page }) => {
    await inside(page, "actividades");
    const ids: string[][] = [];
    await page.route("**/signups", async (route) => {
      ids.push(route.request().postDataJSON().items.map((i: { id: string }) => i.id));
      if (ids.length > 1) return route.continue();
      await route.fetch();
      await route.abort();
    });
    await page.goto(activityAt(OUTING, "/inscribir"));
    await person(page, "Nora").click();
    await button(page, "Firmar por Nora").click();
    await expect(page.getByText(/conexión|conectar/i).first()).toBeVisible();
    await expect(person(page, "Nora")).toBeChecked();
    await button(page, "Firmar por Nora").click();
    await expect(title(page, "Ya tiene plaza")).toBeVisible();
    expect(ids[1]).toEqual(ids[0]);
  });

  test("what changed while it was read is not signed: it is shown again, with nobody marked", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await person(page, "Nora").click();
    await meanwhile(page, { id: OUTING, place: "Refugio de Peña Alta" });
    await button(page, "Firmar por Nora").click();
    await expect(page.getByText("Lugar: Refugio de Peña Alta")).toBeVisible();
    await expect(person(page, "Nora")).not.toBeChecked();
    expect(await signupOf(page, OUTING, NORA)).toBeUndefined();
  });

  test("with a place for one of the two, the family chooses who goes and who waits", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await person(page, "Nora").click();
    await person(page, "Mario").click();
    await meanwhile(page, { id: OUTING, free: 1 });
    await button(page, "Firmar por Nora y Mario").click();
    await expect(title(page, "Solo queda 1 plaza")).toBeVisible();
    expect(await signupOf(page, OUTING, NORA)).toBeUndefined();
    await button(page, /^Va Mario/).click();
    await expect(title(page, "Ya tiene plaza")).toBeVisible();
    await expect(page.getByText(/Nora queda en la lista de espera/)).toBeVisible();
    expect((await signupOf(page, OUTING, MARIO))?.status).toBe("accepted");
    expect((await signupOf(page, OUTING, NORA))?.status).toBe("waiting");
  });

  test("if none is left, nothing was signed and it offers to wait", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await person(page, "Nora").click();
    await meanwhile(page, { id: OUTING, free: 0 });
    await button(page, "Firmar por Nora").click();
    await expect(title(page, "¿Quién espera?")).toBeVisible();
    await expect(page.getByText("No se ha firmado nada.")).toBeVisible();
    await person(page, "Nora").click();
    await button(page, "Apuntar a Nora").click();
    await expect(title(page, "En lista de espera")).toBeVisible();
    expect((await signupOf(page, OUTING, NORA))?.status).toBe("waiting");
  });

  test("closed or cancelled meanwhile, it says so and there is nothing to sign", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await person(page, "Nora").click();
    await meanwhile(page, { id: OUTING, close: true });
    await button(page, "Firmar por Nora").click();
    await expect(page.getByText("Ya no se puede: el plazo ha terminado.")).toBeVisible();
    await expect(button(page, /Firmar/)).toHaveCount(0);
    await meanwhile(page, { id: OUTING, cancel: true });
    await page.goto(activityAt(OUTING));
    await expect(page.getByText("El grupo ha cancelado esta actividad. No tienes que hacer nada.")).toBeVisible();
    await expect(link(page, /Inscribir/)).toHaveCount(0);
  });

  test("who cannot sign sees it and who can, and is offered nothing to press", async ({ page }) => {
    await inside(page, "actividades-sin-permiso");
    await page.goto(activityAt(OUTING));
    await expect(page.getByText("Puede hacerlo Luis Herrero.")).toBeVisible();
    await expect(link(page, /Inscribir/)).toHaveCount(0);
    await page.goto(activityAt(OUTING, "/inscribir"));
    await expect(button(page, /Firmar/)).toHaveCount(0);
  });

  test("a holder who is also a guardian signs each text apart", async ({ page }) => {
    await inside(page, "actividades-titular-con-hijos");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await expect(page.getByText(/^Confirmo que participaré/)).toBeVisible();
    await button(page, "Inscribir a Nora y Mario, con otro texto").click();
    await expect(page.getByText(/^Autorizo a mi hijo o hija/)).toBeVisible();
    await person(page, "Mario").click();
    await button(page, "Firmar por Mario").click();
    await expect(title(page, "Ya tiene plaza")).toBeVisible();
    expect(await signupOf(page, OUTING, NORA)).toBeUndefined();
  });

  test("without a connection nothing can be signed, and it can when it comes back", async ({ page, context }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await person(page, "Nora").click();
    await context.setOffline(true);
    await expect(button(page, "Firmar por Nora")).toBeDisabled();
    await context.setOffline(false);
    await button(page, "Firmar por Nora").click();
    await expect(title(page, "Ya tiene plaza")).toBeVisible();
  });
});

test.describe("answering the group", () => {
  test("an offered place, from the home to accepting it", async ({ page }) => {
    await inside(page, "actividades");
    const sent = recordRequests(page);
    await page.goto("/inicio");
    await link(page, /Ver la plaza/).click();
    await expect(title(page, "Hay una plaza para Nora")).toBeVisible();
    await expect(page.getByText("Hasta mañana, vie 6 nov, a las 18:00")).toBeVisible();
    await button(page, "Firmar y aceptar la plaza").dblclick();
    await expect(title(page, "Ya tiene plaza")).toBeVisible();
    const bodies = sentTo(sent, "/authorization");
    expect(bodies).toHaveLength(1);
    expect(problemsWith("ActivitySignature", bodies[0])).toEqual([]);
    await button(page, "Ver el calendario").click();
    await expect(link(page, /Ruta de los molinos.*Nora tiene plaza/)).toBeVisible();
    await page.goto("/inicio");
    await expect(link(page, /Ver la plaza/)).toHaveCount(0);
  });

  test("not wanting it is said on a screen of its own, that tells what it means", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(ROUTE, "/firmar"));
    await link(page, "No la queremos").click();
    await expect(title(page, "¿Nora no va?")).toBeVisible();
    await expect(page.getByText("Su plaza queda libre para otra persona.")).toBeVisible();
    await button(page, "Dejarlo como está").click();
    await expect(title(page, "Hay una plaza para Nora")).toBeVisible();
    expect((await signupOf(page, ROUTE, NORA))?.status).toBe("place-offered");
    await link(page, "No la queremos").click();
    await button(page, "Decir que no va").dblclick();
    await expect(title(page, "Ruta de los molinos")).toBeVisible();
    expect(await signupOf(page, ROUTE, NORA)).toBeUndefined();
  });

  test("an offer that ran out is not accepted, and it says so", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(ROUTE, "/firmar"));
    await expect(title(page, "Hay una plaza para Nora")).toBeVisible();
    await meanwhile(page, { id: ROUTE, expire: true });
    await button(page, "Firmar y aceptar la plaza").click();
    await expect(title(page, "No hay nada que firmar")).toBeVisible();
    await expect(page.getByText("El plazo para aceptar la plaza ha terminado. No se ha firmado nada.")).toBeVisible();
  });

  test("signing again for both keeps their places, and if one fails pressing again goes on", async ({ page }) => {
    await inside(page, "actividades");
    let calls = 0;
    const ids = new Map<string, Set<string>>();
    await page.route("**/v1/family/activity-signups/*/authorization", (route) => {
      calls++;
      const to = route.request().url();
      ids.set(to, (ids.get(to) ?? new Set()).add(route.request().postDataJSON().id));
      return calls === 2 ? route.abort() : route.continue();
    });
    await page.goto(activityAt(CHRISTMAS, "/firmar"));
    await expect(title(page, "Ha cambiado. Firma otra vez")).toBeVisible();
    await button(page, "Firmar por Nora y Mario").click();
    await expect(button(page, "Firmar por Nora y Mario")).toBeEnabled();
    await button(page, "Firmar por Nora y Mario").click();
    await expect(title(page, "Firmado otra vez")).toBeVisible();
    // The same signature for each one, both times.
    expect([...ids.values()].map((s) => s.size)).toEqual([1, 1]);
    for (const child of [NORA, MARIO]) expect(await signupOf(page, CHRISTMAS, child)).toMatchObject({ status: "accepted", authorization: "signed" } satisfies Partial<Signup>);
  });

  test("what the kraal signed up on the spot is authorized here", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(PLANETARIUM));
    await expect(page.getByText("Falta tu firma")).toBeVisible();
    await link(page, "Leer y firmar").click();
    await button(page, "Firmar y autorizar").click();
    await expect(title(page, "Ya puede ir")).toBeVisible();
  });
});

test("cancelling frees the place, one at a time, and it can be asked for again", async ({ page }) => {
  await inside(page, "actividades-los-dos");
  await page.goto(activityAt(OUTING));
  await link(page, /Cancelar.*Mario/).click();
  await expect(title(page, "¿Mario ya no va?")).toBeVisible();
  await button(page, "Cancelar su inscripción").click();
  await expect(title(page, "Acampada de otoño")).toBeVisible();
  await expect(link(page, "Inscribir a Mario")).toBeVisible();
  expect((await signupOf(page, OUTING, NORA))?.status).toBe("accepted");
});

test("waiting is not signing: it can be left, and nobody pays", async ({ page }) => {
  await inside(page, "actividades-completa");
  const sent = recordRequests(page);
  await page.goto(activityAt(ROUTE));
  await button(page, "Apuntar a la lista de espera").click();
  await expect(title(page, "En lista de espera")).toBeVisible();
  const bodies = sentTo(sent, "/waitlist");
  expect(problemsWith("NewActivitySignup", bodies[0])).toEqual([]);
  await button(page, "Ver la actividad").click();
  await link(page, /Quitar.*Nora/).click();
  await button(page, "Quitar de la lista").click();
  await expect(button(page, "Apuntar a la lista de espera")).toBeVisible();
});

test("what takes no signups says so, and what was cancelled asks for nothing", async ({ page }) => {
  await inside(page, "actividades");
  await page.goto(activityAt(TROOP_MEETING));
  await expect(page.getByText("No hace falta inscribirse.")).toBeVisible();
  await page.goto(activityAt(SALE));
  await expect(page.getByText("Iba a ser de 10:00 a 14:00")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("one that is not mine is not there, and there is a way back", async ({ page }) => {
  await inside(page, "actividades-titular", SOFIA_PRIETO);
  await page.goto(activityAt(PLANETARIUM));
  await expect(page.getByText("Esta actividad ya no está disponible.")).toBeVisible();
  await expect(page.getByText("planetario")).toHaveCount(0);
});

test("opened from outside, finishing stays inside the app", async ({ page }) => {
  await inside(page, "actividades-los-dos");
  // The page before is not one of the app's places: «back» would leave it.
  await page.goto(activityAt(OUTING, `/cancelar/${MARIO}`));
  await button(page, "Cancelar su inscripción").click();
  await expect(title(page, "Acampada de otoño")).toBeVisible();
  await page.goto(activityAt(CHRISTMAS, "/firmar"));
  await button(page, "Firmar por Nora y Mario").click();
  await button(page, "Ver el calendario").click();
  await expect(title(page, "Calendario")).toBeVisible();
});

test("a notification opens the activity", async ({ page }) => {
  await inside(page, "actividades");
  await page.goto(`/abrir#screen=activity&groupId=0193f1a0-0000-7000-8000-000000000214&referenceId=${OUTING}`);
  await expect(title(page, "Acampada de otoño")).toBeVisible();
});

test("the link is made once, shown once, and nothing in the browser keeps it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await inside(page, "actividades");
  await page.goto("/calendario/enlace");
  await button(page, "Crear mi enlace").dblclick();
  await expect(title(page, "Tu enlace")).toBeFocused();
  const address = (await page.getByText(/^https:.*\.ics$/).textContent())!;
  await button(page, "Copiar").click();
  await expect(button(page, "Copiado")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
  expect(await writtenDown(page)).not.toContain(address.split("/").at(-1)!);
  await page.reload();
  await expect(page.getByText("Tienes un enlace activo desde el jue 5 nov")).toBeVisible();
  await expect(page.getByText(/\.ics/)).toHaveCount(0);
  await button(page, "Anular el enlace").click();
  await expect(page.getByText("Enlace anulado. Ya no funciona en ningún calendario.")).toBeVisible();
  await expect(button(page, "Crear mi enlace")).toBeVisible();
});

test("nothing of the activities stays in the browser", async ({ page }) => {
  await inside(page, "actividades");
  for (const at of ["/calendario", "/calendario/mes", activityAt(OUTING), activityAt(ROUTE, "/firmar")]) {
    await page.goto(at);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  const kept = await writtenDown(page);
  for (const word of ["molinos", "Acampada", "Refugio", "Nora", "Mario"]) expect(kept).not.toContain(word);
});
