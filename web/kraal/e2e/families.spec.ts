import { expect, test, type Page } from "@playwright/test";
import { enlargeText, expectNoAxeProblems, expectNoSidewaysScroll, open, recordRequests, simulate, waiting } from "./helpers";

// Package 03 on the kraal's web: who can come into the app, invitations and requests to be linked. All invented.

const VEGA = "/censo/0193f1a0-0000-7000-8000-0000000d0063";
const LUCIA = "/censo/0193f1a0-0000-7000-8000-0000000d0060";
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) => page.getByRole("table", { name: "Tutores y personas adultas" }).getByRole("row").filter({ hasText: name });
const choose = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(name) }).click();
const check = (page: Page) => dialog(page).getByRole("checkbox").click();

test("says whom each one sees and how they are in the app, with no request for each person", async ({ page }) => {
  const asked = recordRequests(page);
  await open(page, "tutores");
  await expect(row(page, "Rosa Rey")).toContainText(/Vega Montes Rey.*Sin invitar/);
  await expect(row(page, "Javier Herrero")).toContainText("Invitación enviada");
  await expect(row(page, "Mayor de edad")).toContainText(/Sofía Navarro Gil.*Mayor de edad.*Su propia ficha.*Con cuenta.*Ha confirmado/);
  expect(asked(/GET .*\/members\//)).toBe(0);

  await page.getByRole("radio", { name: /^Sin invitar/ }).or(page.getByRole("button", { name: /^Sin invitar/ })).first().click();
  await expect(row(page, "Rosa Rey")).toBeVisible();
  await expect(row(page, "Ana Campos")).toHaveCount(0);
});

test("a wrong address, or one that nobody has checked, is not sent; a double press sends it once", async ({ page }) => {
  const asked = recordRequests(page);
  await page.goto(VEGA);
  await expect(page.getByText(/La enviada a rosa\.rey@example\.com .* ha caducado/)).toBeVisible();
  await page.getByRole("button", { name: "Invitar a Rosa Rey" }).click();
  const email = dialog(page).getByLabel("Correo de Rosa Rey");
  await expect(email).toHaveValue("rosa.rey@example.com");
  await expect(dialog(page)).toContainText("verá la ficha de un menor");
  await expect(dialog(page)).toContainText("Verá la ficha de Vega Montes Rey.");
  const send = dialog(page).getByRole("button", { name: "Enviar invitación" });

  await email.fill("rosa.rey@");
  await send.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await email.fill("rosa@example.com");
  await send.click();
  await expect(dialog(page).getByText("Compruébalo y marca la casilla antes de enviar.")).toBeVisible();
  await expectNoAxeProblems(page);
  await check(page);
  // Another address has to be checked again.
  await email.fill("rosa.nueva@example.com");
  await expect(dialog(page).getByRole("checkbox")).not.toBeChecked();
  expect(asked(/POST .*invitations/)).toBe(0);
  await check(page);
  await send.dblclick();
  await expect(page.getByText("Invitación enviada a Rosa Rey.")).toBeVisible();
  await expect(page.getByText(/Enviada a rosa\.nueva@example\.com/)).toBeVisible();
  expect(asked(/POST .*invitations/)).toBe(1);
});

test("sending it again with the address corrected, and cancelling it", async ({ page }) => {
  await page.goto(LUCIA);
  await page.getByRole("button", { name: "Reenviar la invitación de Javier Herrero" }).click();
  await expect(dialog(page)).toContainText("la anterior deja de valer");
  await dialog(page).getByLabel("Correo de Javier Herrero").fill("javier@example.com");
  await check(page);
  await dialog(page).getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(/Enviada a javier@example\.com/)).toBeVisible();

  await page.getByRole("button", { name: "Anular la invitación de Javier Herrero" }).click();
  await expect(dialog(page)).toContainText("javier@example.com");
  await dialog(page).getByRole("button", { name: "Anular invitación" }).click();
  await expect(page.getByText("Invitación anulada. El enlace ya no vale.")).toBeVisible();
  await expect(page.getByText(/La enviada a javier@example\.com .* está anulada/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Invitar a Javier Herrero" })).toBeVisible();
});

test("several at once: each with its address in view, and not the same for two", async ({ page }) => {
  await open(page, "tutores");
  for (const name of ["Rosa Rey", "Javier Herrero", "Ana Campos"]) await choose(page, name);
  await page.getByRole("button", { name: "Invitar", exact: true }).click();
  await expect(dialog(page)).toContainText("1 de las elegidas ya tiene cuenta");
  await expect(dialog(page).getByLabel("Correo de Javier Herrero")).toHaveValue("javier.herrero@example.com");
  await dialog(page).getByLabel("Correo de Rosa Rey").fill("Javier.Herrero@example.com");
  await expect(dialog(page).getByText("La misma dirección está escrita para más de una persona")).toBeVisible();
  await dialog(page).getByLabel("Correo de Rosa Rey").fill("rosa@example.com");
  await check(page);
  await expectNoAxeProblems(page);
  await dialog(page).getByRole("button", { name: "Enviar 2 invitaciones" }).click();
  await expect(page.getByText("2 invitaciones enviadas.")).toBeVisible();
  await expect(row(page, "Rosa Rey")).toContainText("Invitación enviada");

  for (const name of ["Rosa Rey", "Javier Herrero"]) await choose(page, name);
  await page.getByRole("button", { name: "Anular invitaciones" }).click();
  await expect(dialog(page)).toContainText("rosa@example.com");
  await dialog(page).getByRole("button", { name: "Anular 2 invitaciones" }).click();
  await expect(page.getByText("2 invitaciones anuladas.")).toBeVisible();
  await expect(row(page, "Javier Herrero")).toContainText("Sin invitar");
});

test("if they have just come in, it is said and what was written stays", async ({ page }) => {
  await simulate(page, { scenario: "overtaken" });
  await page.goto(VEGA);
  await page.getByRole("button", { name: "Invitar a Rosa Rey" }).click();
  await check(page);
  await dialog(page).getByRole("button", { name: "Enviar invitación" }).click();
  await expect(dialog(page).getByText("No se ha enviado: Rosa Rey ya tiene cuenta o ya no consta en el grupo.")).toBeVisible();
  await expect(dialog(page).getByLabel("Correo de Rosa Rey")).toHaveValue("rosa.rey@example.com");
  await dialog(page).getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("button", { name: /Rosa Rey/ })).toHaveCount(0);

  await page.goto(LUCIA);
  await page.getByRole("button", { name: "Anular la invitación de Javier Herrero" }).click();
  await dialog(page).getByRole("button", { name: "Anular invitación" }).click();
  await expect(dialog(page).getByText(/Ya no estaba pendiente: la han aceptado/)).toBeVisible();
});

test("a request to be linked says it proves nothing, invites nobody by itself, and is answered", async ({ page }) => {
  const asked = recordRequests(page);
  await open(page, "vinculos");
  await expect(page.getByRole("navigation", { name: "Tipos de solicitud" }).getByRole("link", { name: /Peticiones de vínculo\s*2/ })).toBeVisible();
  await waiting(page, "Vega Montes Rey").click();
  await expect(page.getByText(/Que alguien lo diga no prueba nada/)).toBeVisible();
  await expect(page.getByText("Vega Montes Rey · Castores")).toBeVisible();
  expect(asked(/POST/)).toBe(0);
  await page.getByRole("button", { name: "Invitar a Rosa Rey" }).click();
  await check(page);
  await dialog(page).getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText("Invitación enviada a Rosa Rey.")).toBeVisible();
  // Inviting does not take it away: there may be another guardian.
  expect(asked(/POST .*handle/)).toBe(0);
  await page.getByRole("button", { name: "Dar por atendida" }).click();
  await dialog(page).getByRole("button", { name: "Dar por atendida" }).dblclick();
  await expect(page.getByText("Petición de Vega Montes Rey atendida.")).toBeVisible();
  expect(asked(/POST .*handle/)).toBe(1);

  // The next one opens, and matches nobody.
  await expect(page.getByText(/Nadie del censo tiene ese nombre/)).toBeVisible();
  await page.getByRole("button", { name: "Descartar" }).click();
  await dialog(page).getByRole("button", { name: "Descartar petición" }).click();
  await expect(page.getByText("Nada por responder")).toBeVisible();
});

test("one that somebody else has already answered says so", async ({ page }) => {
  await page.goto("/solicitudes/vinculos/0193f1a0-0000-7000-8000-0000000f2099");
  await expect(page.getByText("Ya la ha atendido otra persona del kraal.")).toBeVisible();
});

test("whoever does not manage families sees neither the page nor the addresses", async ({ page }) => {
  await simulate(page, { persona: "section-coordinator" });
  const asked = recordRequests(page);
  await page.goto("/familias");
  await expect(page.getByRole("heading", { level: 1, name: "Familias" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Tu cargo no permite hacer esto");
  expect(asked(/GET .*\/kraal\/members/)).toBe(0);
  await expect(page.getByRole("link", { name: "Familias" })).toHaveCount(0);
  await page.goto(LUCIA);
  await expect(page.getByText("Invitación enviada")).toBeVisible();
  await expect(page.getByText("javier.herrero@example.com")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /invitación|Invitar/ })).toHaveCount(0);
});

const SIZES = { 360: { width: 360, height: 800 }, 1200: { width: 1200, height: 900 }, escritorio: { width: 1440, height: 1000 } } as const;
for (const scheme of ["light", "dark"] as const) {
  const theme = scheme === "light" ? "claro" : "oscuro";
  for (const [size, viewport] of Object.entries(SIZES)) {
    test(`inviting and a request · ${size} · ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport);
      await page.goto(LUCIA);
      await page.getByRole("button", { name: "Reenviar la invitación de Javier Herrero" }).click();
      await expect(dialog(page).getByRole("checkbox")).toBeVisible();
      await expectNoAxeProblems(page);
      await expect(page).toHaveScreenshot(`invitar-${size}-${theme}.png`);
      await page.goto("/solicitudes/vinculos/0193f1a0-0000-7000-8000-0000000f2001");
      await expect(page.getByText("Vega Montes Rey · Castores")).toBeVisible();
      await expectNoAxeProblems(page);
      await expectNoSidewaysScroll(page);
      await expect(page).toHaveScreenshot(`peticion-vinculo-${size}-${theme}.png`, { fullPage: true });
    });
  }
}

test("inviting and a request fit on a phone with the text at 200 %", async ({ page }) => {
  await page.setViewportSize(SIZES[360]);
  await page.goto("/solicitudes/vinculos/0193f1a0-0000-7000-8000-0000000f2001");
  await expect(page.getByText("Vega Montes Rey · Castores")).toBeVisible();
  await enlargeText(page);
  await expectNoSidewaysScroll(page);
  await expect(page).toHaveScreenshot("peticion-vinculo-360-letra-200.png", { fullPage: true });
  await page.getByRole("button", { name: "Invitar a Rosa Rey" }).click();
  await dialog(page).getByRole("checkbox").scrollIntoViewIfNeeded();
  await expectNoSidewaysScroll(page);
});
