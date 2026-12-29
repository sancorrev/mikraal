import { expect, test } from "@playwright/test";

// The service worker with a push of the browser's own tools, not of Google's nor Apple's. Not in the light headless
// Chromium of the other tests, which never lets show a notification.
test.use({ channel: "chromium" });

test("a push, simulated by the browser, shows what the server says and keeps nothing", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((found) => cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && found(registrations[0].registrationId)));
  await cdp.send("ServiceWorker.enable");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const data = JSON.stringify({ id: "0193f1a0-0000-7000-a000-000000000099", title: "Brezo 214 · Nuevo aviso", body: "Ábrelo en la app para leerlo.", data: { kind: "notice", screen: "notice", url: "https://example.com" } });
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId: await registered, data });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, data: n.data as unknown })));
  await expect.poll(shown).toEqual([{ title: "Brezo 214 · Nuevo aviso", body: "Ábrelo en la app para leerlo.", data: { address: "/abrir#screen=notice" } }]);
  expect(await page.evaluate(async () => {
    let all = "";
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) all += r.url;
    return all;
  })).not.toMatch(/abrir|v1/);
});
