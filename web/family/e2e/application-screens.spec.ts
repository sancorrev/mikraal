import { expect, test, type Page } from "@playwright/test";
import { BREZO, setScenario } from "./account-helpers";
import { CARLA, NORA, NORA_GUARDIANS, seedDraft, sentApplication, SERGIO, signedInAsCarla, wheelValue } from "./application-helpers";

// 08 to 14 with the example data of docs/diseno/app/pantallas, as regression references.
async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

/**
 * Text that goes out of its box or off the screen sideways. It looks at the text itself: a decoration that a
 * card clips on purpose (the feathers) is not a cut. The wheel's rows count too.
 */
function cutTexts(page: Page) {
  return page.evaluate(() => {
    const found = new Set<string>();
    for (const element of document.querySelectorAll("button, a, li, li span, label, h1, h2, p, [role=radio], [data-value]")) {
      const box = element.getBoundingClientRect();
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim();
        if (!text) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (r.width && (r.left < box.left - 1 || r.right > box.right + 1 || r.left < -1 || r.right > innerWidth + 1)) found.add(text);
        }
      }
    }
    return [...found];
  });
}

const LEO = { name: "Leo", surnames: "Prueba Sintética", birthDate: "2023-03-02" };

async function open(page: Page, step: string, seed: Parameters<typeof seedDraft>[1] = { step }) {
  await seedDraft(page, seed);
  await page.goto(step);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const screens: Record<string, (page: Page) => Promise<void>> = {
  "08-para-quien": async (page) => {
    await page.goto(`/solicitud/nueva?grupo=${BREZO}`);
    await page.waitForURL("**/solicitud/para-quien");
    await expect(page.getByRole("button", { name: "Seguir" })).toBeEnabled();
  },
  "09-nombre": async (page) => {
    await open(page, "/solicitud/nombre", { step: "/solicitud/nombre", member: { name: NORA.name, surnames: NORA.surnames } });
    await expect(page.getByLabel("Apellidos")).toHaveValue(NORA.surnames);
  },
  "10-fecha": async (page) => {
    await open(page, "/solicitud/fecha", { step: "/solicitud/fecha", member: NORA });
    await expect.poll(() => wheelValue(page, "Año")).toBe("2014");
    await expect(page.getByText("Tropa", { exact: true })).toBeVisible();
  },
  "11-tutores": async (page) => {
    await open(page, "/solicitud/tutores", { step: "/solicitud/tutores", member: NORA, guardians: NORA_GUARDIANS });
    await expect(page.getByText("Sergio Vidal Peña")).toBeVisible();
  },
  "12-persona": async (page) => {
    await open(page, "/solicitud/persona?n=nueva", { step: "/solicitud/tutores", member: NORA, guardians: [NORA_GUARDIANS[0]!] });
    await page.getByLabel("Nombre", { exact: true }).fill(SERGIO.name);
    await page.getByLabel("Apellidos").fill(SERGIO.surnames);
    await page.getByLabel("Correo").fill(SERGIO.email);
    await page.getByRole("radio", { name: "Padre" }).click();
  },
  "13-revisar": async (page) => {
    await open(page, "/solicitud/revisar", { step: "/solicitud/revisar", member: NORA, guardians: NORA_GUARDIANS });
    await expect(page.getByText("14 de mayo de 2014")).toBeVisible();
  },
  "14-enviada": async (page) => {
    await sentApplication(page);
    await page.goto("/solicitud/enviada");
    await expect(page.getByText("Decide la coordinación de Tropa")).toBeVisible();
  },
};

test.beforeEach(async ({ page }) => {
  await signedInAsCarla(page);
});

for (const [name, show] of Object.entries(screens)) {
  for (const [size, viewport] of [
    ["390", { width: 390, height: 844 }],
    ["360", { width: 360, height: 740 }],
    ["430", { width: 430, height: 932 }],
  ] as const) {
    test(`${name} at ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await show(page);
      await settle(page);
      await expect(page).toHaveScreenshot(`${name}-${size}.png`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }

  test(`${name} with text at 200 %`, async ({ page }) => {
    await show(page);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await settle(page);
    await expect(page).toHaveScreenshot(`${name}-letra-200.png`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page).toHaveScreenshot(`${name}-letra-200-final.png`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect(await cutTexts(page)).toEqual([]);
  });
}

for (const name of ["10-fecha", "13-revisar", "14-enviada"]) {
  test(`${name} on a desktop`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await screens[name]!(page);
    await settle(page);
    await expect(page).toHaveScreenshot(`${name}-escritorio.png`);
  });
}

test("08 · could not load", async ({ page }) => {
  await seedDraft(page, { step: "/solicitud/para-quien" });
  await setScenario(page, "error");
  await page.goto("/solicitud/para-quien");
  await expect(page.getByRole("button", { name: "Intentarlo otra vez" })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("08-error.png");
});

test("09 · saving, slowly", async ({ page }) => {
  await screens["09-nombre"]!(page);
  await setScenario(page, "lento");
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("button", { name: "Un momento…" })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page).toHaveScreenshot("09-guardando.png");
});

test("09 · what is missing", async ({ page }) => {
  await open(page, "/solicitud/nombre");
  await page.getByRole("switch", { name: /Tiene hermanos en el grupo/ }).click();
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Falta este dato.")).toHaveCount(3);
  await settle(page);
  await expect(page).toHaveScreenshot("09-faltan-datos.png");
});

test("10 · the waiting list", async ({ page }) => {
  await open(page, "/solicitud/fecha", { step: "/solicitud/fecha", member: LEO });
  await expect(page.getByText("Lista de espera", { exact: true })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("10-lista-de-espera.png");
});

test("10 · the long months fit: on a narrow phone and with text at 200 %", async ({ page }) => {
  await open(page, "/solicitud/fecha", { step: "/solicitud/fecha", member: { ...NORA, birthDate: "2014-09-14" } });
  const chosen = page.locator('[data-value="9"][data-distance="0"]');
  for (const [width, size, shown] of [
    [390, "100%", "septiembre"],
    [360, "100%", "sept"],
    [390, "200%", "sept"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((f) => (document.documentElement.style.fontSize = f), size);
    await expect(chosen).toHaveText(shown);
    await settle(page);
    expect(await cutTexts(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`10-septiembre-${width}-${size === "100%" ? "100" : "200"}.png`);
  }
  // A screen reader says the whole name.
  expect(await wheelValue(page, "Mes")).toBe("septiembre");
});

test("10 · saving fails", async ({ page }) => {
  await screens["10-fecha"]!(page);
  await setScenario(page, "error");
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Algo ha fallado", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("10-error.png");
});

test("11 · only the person filling in", async ({ page }) => {
  await open(page, "/solicitud/tutores", { step: "/solicitud/tutores", member: NORA, guardians: [{ ...CARLA, isMe: true }] });
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Di qué eres de Nora", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("11-solo-yo.png");
});

test("11 · offline", async ({ page, context }) => {
  await screens["11-tutores"]!(page);
  await settle(page);
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión.", { exact: false })).toBeVisible();
  await expect(page).toHaveScreenshot("11-sin-conexion.png");
  await context.setOffline(false);
});

test("12 · what is missing", async ({ page }) => {
  await open(page, "/solicitud/persona?n=nueva", { step: "/solicitud/tutores", member: NORA, guardians: [NORA_GUARDIANS[0]!] });
  await page.getByLabel("Correo").fill("sergio.vidal");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Elige una opción.")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("12-faltan-datos.png");
});

test("12 · what I am to the child", async ({ page }) => {
  await open(page, "/solicitud/persona?n=yo", { step: "/solicitud/tutores", member: NORA, guardians: [{ ...CARLA, isMe: true }] });
  await settle(page);
  await expect(page).toHaveScreenshot("12-yo.png");
});

test("13 · sending fails", async ({ page }) => {
  await screens["13-revisar"]!(page);
  await setScenario(page, "error");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByText("Algo ha fallado", { exact: false })).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("13-error.png");
});

test("14 · the waiting list", async ({ page }) => {
  await sentApplication(page, LEO);
  await page.goto("/solicitud/enviada");
  await expect(page.getByText("En lista de espera")).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("14-lista-de-espera.png");
});

test("14 · loading", async ({ page }) => {
  await sentApplication(page);
  await setScenario(page, "lento");
  await page.goto("/solicitud/enviada");
  await expect(page.getByText("Cargando la solicitud…")).toBeVisible();
  await expect(page).toHaveScreenshot("14-cargando.png");
});
