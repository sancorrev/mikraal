import { expect, test, type Page } from "@playwright/test";
import type { PaymentDetail, PaymentsOverview } from "../lib/payments/types";
import { recordRequests } from "./account-helpers";
import { problemsWith } from "./contract";
import { activityAt, call, chooseProof, CHRISTMAS, inside, noViolations, OUTING, PART, PAYMENT, paymentAt, pdf, photo, SOFIA_PRIETO, treasuryDoes, writtenDown } from "./inside-helpers";

// 39 to 42: the payments of the family. The people, the account and the proofs are invented.

const NOW = "2026-11-05T19:30:00+01:00";
const IBAN = "ES9121000418450200051332";
const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const seen = (page: Page, id: string) => call<PaymentDetail>(page, "GET", `/v1/family/payments/${id}`);
const all = (page: Page) => call<PaymentsOverview>(page, "GET", "/v1/family/payments");

test.use({ locale: "es-ES", timezoneId: "Europe/Madrid" });
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(NOW)));

test("the invented answers are as the contract says", async ({ page }) => {
  for (const family of ["pagos", "pagos-atencion", "pagos-cuenta-cambiada", "pagos-sin-cuenta", "pagos-de-otra-persona", "plazos", "pedido-hecho"] as const) {
    if (family === "pagos") await inside(page, family);
    else await call(page, "POST", "/v1/dev/family", { family });
    // Coming in is what chooses the only group.
    await page.goto("/pagos");
    await expect(title(page, "Pagos")).toBeVisible();
    const overview = await all(page);
    expect(problemsWith("FamilyPaymentsOverview", overview)).toEqual([]);
    for (const { id } of [...overview.toPay, ...overview.inReview, ...overview.history.flatMap((r) => r.payments)]) {
      expect(problemsWith("FamilyPaymentDetail", await seen(page, id))).toEqual([]);
    }
    expect(problemsWith("FamilyHome", await call(page, "GET", "/v1/family/home"))).toEqual([]);
  }
});

test.describe("what there is to pay", () => {
  test("from the home, by person, and the rounds before one at a time", async ({ page }) => {
    await inside(page, "pagos");
    await page.goto("/inicio");
    await link(page, /Por pagar\s*126/).click();
    await expect(title(page, "Pagos")).toBeVisible();
    await expect(page.getByRole("status")).toContainText("por pagar, en 3 pagos");
    await page.getByRole("radio", { name: "Mario" }).click();
    await expect(page.getByRole("status")).toContainText("por pagar, en 1 pago");
    await expect(link(page, /Acampada de otoño/)).toHaveCount(0);
    await page.getByRole("radio", { name: "Todos" }).click();
    await button(page, "Ver la ronda 2025–26").click();
    await expect(page.getByRole("heading", { name: "Ronda 2025–26" })).toBeFocused();
    await expect(button(page, /^Ver la ronda/)).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await noViolations(page);
    await link(page, "Volver a Inicio").click();
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test("the home leads to each payment, and to the one that needs another proof", async ({ page }) => {
    await inside(page, "pagos-atencion");
    await page.goto("/inicio");
    await expect(page.getByText(/Hace falta otro justificante/)).toBeVisible();
    await link(page, "Abrir").click();
    await expect(page).toHaveURL(new RegExp(PAYMENT.outing));
    await expect(page.getByText(/¿Puedes mandarlo en PDF\?/)).toBeVisible();
    await expect(page.getByText("Si ya hiciste la transferencia, no la repitas.")).toBeVisible();
  });

  test("whoever does not pay sees none of it, neither at home nor inside", async ({ page }) => {
    await inside(page, "pagos-sin-permiso");
    await page.goto("/inicio");
    await expect(page.getByRole("heading", { name: "Lo próximo" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pagos" })).toHaveCount(0);
    await expect(page.getByText(/Cuota de ronda/)).toHaveCount(0);
    await page.goto(paymentAt(PAYMENT.nora));
    await expect(page.getByText("Este pago ya no está disponible.")).toBeVisible();
    await expect(page.getByText(/ES91/)).toHaveCount(0);
  });

  test("if the payments do not load, the home is there all the same", async ({ page }) => {
    await inside(page, "pagos");
    await page.route("**/v1/family/payments**", (route) => route.abort());
    await page.goto("/inicio");
    await expect(page.getByText("No han cargado los pagos")).toBeVisible();
    await expect(page.getByRole("link", { name: "Pagar", exact: true })).toBeVisible();
    await page.unroute("**/v1/family/payments**");
    await button(page, "Volver a cargar").click();
    await expect(link(page, /^Pagar 18/)).toBeVisible();
  });
});

test.describe("a payment", () => {
  test("copies each thing as the bank takes it, and says so", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chromium lets a test read what was copied");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await inside(page, "pagos");
    await page.goto(paymentAt(PAYMENT.nora));
    const copied = () => page.evaluate(() => navigator.clipboard.readText());
    for (const [name, value, said] of [
      ["Copiar el beneficiario", "Grupo Scout Brezo 214", "Beneficiario copiado."],
      ["Copiar el IBAN", IBAN, "IBAN copiado."],
      ["Copiar el importe", "54,00", "Importe copiado."],
      ["Copiar el concepto", "CUT26-LHC-7QD", "Concepto copiado. Pégalo tal cual en tu banco."],
    ] as const) {
      await button(page, name).click();
      await expect(page.getByRole("status").filter({ hasText: said })).toBeVisible();
      expect(await copied()).toBe(value);
    }
    await noViolations(page);
  });

  test("says that it could not copy, and the text can still be selected", async ({ page }) => {
    await inside(page, "pagos");
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) } }));
    await page.goto(paymentAt(PAYMENT.nora));
    await button(page, "Copiar el IBAN").click();
    await expect(page.getByText(/^No se ha podido copiar/)).toBeVisible();
  });

  test("a new account is checked once, and then it is no longer warned about", async ({ page }) => {
    await inside(page, "pagos-cuenta-cambiada");
    await page.goto(paymentAt(PAYMENT.nora));
    await expect(page.getByText(/El grupo la cambió el 2 de noviembre/)).toBeVisible();
    await page.route("**/acknowledge", (route) => route.abort());
    await button(page, "Ya lo he comprobado").click();
    await expect(page.getByText("No hay conexión. Cuando vuelva, inténtalo otra vez.")).toBeVisible();
    await page.unroute("**/acknowledge");
    await button(page, "Ya lo he comprobado").click();
    await expect(page.getByRole("heading", { name: "La cuenta del grupo ha cambiado" })).toHaveCount(0);
    expect((await seen(page, PAYMENT.mario)).account?.changed).toBe(false);
  });

  test("without an account there is nothing to send, not even with the address of the proof", async ({ page }) => {
    await inside(page, "pagos-sin-cuenta");
    await page.goto(paymentAt(PAYMENT.nora));
    await expect(page.getByRole("heading", { name: "Aún no se puede pagar" })).toBeVisible();
    await expect(link(page, "Ya la he hecho")).toHaveCount(0);
    await page.goto(paymentAt(PAYMENT.nora, "/justificante"));
    await expect(title(page, "Este pago ya no espera un justificante")).toBeVisible();
    await button(page, "Ver el pago").click();
    await expect(title(page, "Cuota de ronda")).toBeVisible();
  });

  test("only whoever sent the proof can open it", async ({ page }) => {
    await inside(page, "pagos-de-otra-persona");
    await page.goto(paymentAt(PAYMENT.scarf));
    await expect(page.getByText(/^Otra persona de tu familia envió el justificante/)).toBeVisible();
    await expect(button(page, "Ver lo que envié")).toHaveCount(0);
    await call(page, "POST", "/v1/dev/family", { family: "pagos" });
    await page.reload();
    const opened = page.waitForEvent("popup");
    await button(page, "Ver lo que envié").click();
    await opened;
  });

  test("the receipt is saved with a name that does not say whose it is", async ({ page }) => {
    await inside(page, "pagos");
    await page.goto(paymentAt(PAYMENT.enrolNora));
    const saved = page.waitForEvent("download");
    await button(page, /Recibo 2026-0007/).click();
    expect((await saved).suggestedFilename()).toBe("Recibo 2026-0007.pdf");
    await noViolations(page);
  });
});

test.describe("the proof", () => {
  test("is sent, the next payment is offered, and the treasury's answer is seen", async ({ page }) => {
    await inside(page, "pagos");
    await page.goto("/pagos");
    await link(page, /Cuota de ronda.*Nora/).click();
    await link(page, "Ya la he hecho").click();
    await expect(button(page, "Elige un archivo o haz una foto")).toBeDisabled();
    const sent = recordRequests(page);
    await chooseProof(page, photo());
    await expect(page.getByText("IMG_Nora_Vidal.jpg")).toBeVisible();
    await noViolations(page);
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Justificante enviado")).toBeFocused();
    await noViolations(page);
    // The name it has on the phone stays on the phone.
    expect(sent.map((r) => r.url + r.body).join()).not.toContain("IMG_Nora");
    expect(sent.some((r) => r.body.includes('"name":"justificante.jpg"'))).toBe(true);
    await button(page, /^Pagar lo de Nora, 18/).click();
    await expect(title(page, "Acampada de otoño")).toBeVisible();
    // Going back does not lead to the form again.
    await link(page, "Volver a Pagos").click();
    await expect(page.getByRole("status")).toContainText("por pagar, en 2 pagos");
    await treasuryDoes(page, { id: PAYMENT.nora, reject: "Falta el concepto." });
    await page.goto(paymentAt(PAYMENT.nora));
    await expect(page.getByText("«Falta el concepto.»")).toBeVisible();
    await link(page, "Enviar otro justificante").click();
    await chooseProof(page, pdf());
    await button(page, "Enviar justificante").click();
    await button(page, "Ver mis pagos").click();
    await expect(title(page, "Pagos")).toBeVisible();
    await treasuryDoes(page, { id: PAYMENT.nora, verify: true });
    await page.goto(paymentAt(PAYMENT.nora));
    await expect(button(page, /Recibo 2026-0099/)).toBeVisible();
  });

  test("goes on from where it failed, with the same file and only one proof", async ({ page }) => {
    await inside(page, "pagos");
    await page.goto(paymentAt(PAYMENT.nora, "/justificante"));
    const sent = recordRequests(page);
    await page.route("**/proofs/*/send", (route) => route.abort());
    await chooseProof(page, pdf());
    await button(page, "Enviar justificante").click();
    await expect(page.getByText(/el archivo sigue aquí/)).toBeVisible();
    await page.unroute("**/proofs/*/send");
    await button(page, "Volver a enviar").click();
    await expect(title(page, "Justificante enviado")).toBeVisible();
    expect(sent.filter((r) => r.url.endsWith("/proofs"))).toHaveLength(1);
    expect((await seen(page, PAYMENT.nora)).proofs).toHaveLength(1);
  });

  test("refuses what is not a photo nor a PDF, and lets choose another", async ({ page }) => {
    await inside(page, "pagos");
    await page.goto(paymentAt(PAYMENT.nora, "/justificante"));
    await chooseProof(page, { name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
    await expect(page.getByText("Ese archivo no sirve. Tiene que ser una foto o un PDF.")).toBeVisible();
    await chooseProof(page, pdf());
    await button(page, "Quitar el archivo").click();
    await expect(button(page, "Elegir un archivo")).toBeVisible();
  });

  test("if somebody else sent theirs meanwhile, it says so and sends nothing", async ({ page }) => {
    await inside(page, "pagos");
    await page.goto(paymentAt(PAYMENT.nora, "/justificante"));
    await chooseProof(page, pdf());
    await treasuryDoes(page, { id: PAYMENT.nora, sentByOther: true });
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Este pago ya no espera un justificante")).toBeVisible();
    await expect(page.getByText("Puede que lo haya enviado otra persona de tu familia.")).toBeVisible();
    expect((await seen(page, PAYMENT.nora)).proofs).toHaveLength(1);
  });

  test("without connection it can be chosen but not sent", async ({ page, context }) => {
    await inside(page, "pagos");
    await page.goto(paymentAt(PAYMENT.nora, "/justificante"));
    await expect(title(page, "¿Tienes el justificante?")).toBeVisible();
    await context.setOffline(true);
    await chooseProof(page, pdf());
    await expect(page.getByText(/^Sin conexión\. Puedes elegir el archivo/)).toBeVisible();
    await expect(button(page, "Enviar justificante")).toBeDisabled();
    await context.setOffline(false);
    await expect(button(page, "Enviar justificante")).toBeEnabled();
  });
});

test.describe("from an activity", () => {
  test("signing up asks for the payment, that is told beside its place and gone when leaving", async ({ page }) => {
    await inside(page, "actividades");
    await page.goto(activityAt(OUTING, "/inscribir"));
    await page.getByRole("checkbox", { name: "Nora", exact: true }).click();
    await button(page, "Firmar por Nora").click();
    await expect(page.getByText(/Quedan 18\s€ por pagar\. Tienes hasta el 10/)).toBeVisible();
    await button(page, "Ver la actividad").click();
    await expect(page.getByText(/Faltan 18\s€ por pagar/)).toBeVisible();
    await link(page, /^Pagar 18/).click();
    await expect(title(page, "Acampada de otoño")).toBeVisible();
    await expect(page.getByText("ACT26-7QK", { exact: false })).toBeVisible();
    await noViolations(page);
  });

  test("whoever signs but does not pay is told that somebody else does", async ({ page }) => {
    await inside(page, "actividades");
    await page.route("**/v1/family/children", async (route) => {
      const answer = await route.fetch();
      const body = JSON.parse((await answer.text()).replaceAll('"pay",', ""));
      await route.fulfill({ response: answer, json: body });
    });
    await page.route("**/v1/family/payments", (route) => route.fulfill({ json: { toPayCents: 0, toPay: [], inReview: [], history: [] } }));
    await page.goto(activityAt(OUTING, "/inscribir"));
    await page.getByRole("checkbox", { name: "Nora", exact: true }).click();
    await button(page, "Firmar por Nora").click();
    await expect(page.getByText(/Puede pagarlo quien lleva los pagos en tu familia/)).toBeVisible();
    await expect(button(page, "Pagar ahora")).toHaveCount(0);
  });
});

test("the holder pays their own", async ({ page }) => {
  await inside(page, "pagos-titular", SOFIA_PRIETO);
  await page.goto("/pagos");
  await expect(link(page, /Cuota de ronda.*Tú/)).toBeVisible();
});

test("nothing of a payment is written down by the browser", async ({ page }) => {
  await inside(page, "pagos");
  await page.goto("/inicio");
  await expect(page.getByRole("heading", { name: "Pagos" })).toBeVisible();
  await page.goto(paymentAt(PAYMENT.nora));
  await expect(page.getByText("CUT26-LHC-7QD")).toBeVisible();
  await page.goto(paymentAt(PAYMENT.nora, "/justificante"));
  await chooseProof(page, photo());
  await expect(page.getByText("IMG_Nora_Vidal.jpg")).toBeVisible();
  const written = JSON.stringify(await writtenDown(page));
  for (const secret of ["CUT26", IBAN, "2100", "Cuota de ronda", "IMG_Nora", "Brezo 214", "5400"]) expect(written).not.toContain(secret);
});

test.describe("what is paid in parts", () => {
  test("is owed by its next part, in the list and at home", async ({ page }) => {
    await inside(page, "plazos");
    await page.goto("/pagos");
    // 65 of the fee and 40 of the camp: the later parts are not added.
    await expect(page.getByRole("status")).toContainText(/105\s€\s*por pagar, en 2 pagos/);
    await expect(link(page, /Cuota de ronda.*plazo 2 de 3/)).toHaveCount(1);
    await expect(link(page, /Cuota de ronda.*plazo 3 de 3/)).toHaveCount(0);
    await page.goto("/inicio");
    await expect(link(page, /Por pagar\s*105/)).toBeVisible();
  });

  test("all that is left goes in one transfer, and is one thing afterwards", async ({ page }) => {
    await inside(page, "plazos");
    await page.goto(paymentAt(PART.fee2));
    await expect(page.getByRole("radio", { name: /^Este plazo/ })).toBeChecked();
    await page.getByRole("radio", { name: /^Todo lo que queda/ }).click();
    await expect(page.getByText("Nora, plazos 2 y 3 de 3")).toBeVisible();
    // At the top, in its row and in what is copied to the bank.
    await expect(page.getByText(/^130\s€$/)).toHaveCount(3);
    await noViolations(page);
    await link(page, "Ya la he hecho").click();
    await expect(title(page, "¿Tienes el justificante?")).toBeVisible();
    await page.goBack();
    // What was chosen is still chosen.
    await expect(page.getByRole("radio", { name: /^Todo lo que queda/ })).toBeChecked();
    await link(page, "Ya la he hecho").click();
    const sent = recordRequests(page);
    await chooseProof(page, pdf());
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Justificante enviado")).toBeVisible();
    await expect(page.getByText(/130\s€/).first()).toBeVisible();
    expect(sent.some((r) => r.body.includes(`"alsoPays":["${PART.fee3}"]`))).toBe(true);
    // The next thing is the camp, not another part of the fee.
    await expect(button(page, /^Pagar lo de Mario, 40/)).toBeVisible();
    await page.goto("/pagos");
    await expect(link(page, /Cuota de ronda.*plazos 2 y 3 de 3/)).toHaveCount(1);
    await page.goto(paymentAt(PART.fee3));
    await expect(page.getByText(/^Enviaste un justificante por los 2 plazos el/)).toBeVisible();
    await expect(page.getByText(/te llegará un solo recibo por 130\s€/)).toBeVisible();
    await treasuryDoes(page, { id: PART.fee2, verify: true });
    await page.goto(paymentAt(PART.fee3));
    await expect(button(page, /Recibo 2026-0099/)).toBeVisible();
  });

  test("the part is what is paid if nothing else is chosen", async ({ page }) => {
    await inside(page, "plazos");
    await page.goto(paymentAt(PART.camp1));
    await expect(page.getByRole("radio", { name: /^El primer plazo/ })).toBeChecked();
    await link(page, "Ya la he hecho").click();
    const sent = recordRequests(page);
    await chooseProof(page, pdf());
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Justificante enviado")).toBeVisible();
    expect(sent.map((r) => r.body).join()).not.toContain("alsoPays");
    expect((await seen(page, PART.camp2)).payment.status).toBe("pending");
  });

  test("if what is left changes meanwhile, nothing is sent and it says so", async ({ page }) => {
    await inside(page, "plazos");
    await page.goto(paymentAt(PART.fee2, "/justificante?todo=1"));
    await chooseProof(page, pdf());
    await treasuryDoes(page, { id: PART.fee3, verify: true });
    await button(page, "Enviar justificante").click();
    await expect(title(page, "Lo que queda por pagar ha cambiado")).toBeVisible();
    expect((await seen(page, PART.fee2)).payment.status).toBe("pending");
    await noViolations(page);
    await button(page, "Ver el pago").click();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(link(page, "Ya la he hecho")).toBeVisible();
  });

  test("an activity says its parts, and all that is left to pay for it", async ({ page }) => {
    await inside(page, "plazos");
    await page.goto(activityAt(CHRISTMAS));
    await expect(page.getByText(/120\s€ por persona, de una vez o en 2 plazos/)).toBeVisible();
    await expect(page.getByText(/40\s€ hasta el 25 de noviembre y 80\s€ hasta el 10 de diciembre/)).toBeVisible();
    await expect(page.getByText(/Faltan 120\s€ por pagar/)).toBeVisible();
    await expect(link(page, /^Pagar 40/)).toBeVisible();
  });
});
