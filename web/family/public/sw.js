// mikraal families app service worker.
// It keeps only the shell: the start page, the build's static files, fonts, brand files and icons.
// It also shows the push notifications and opens the screen of each one (see the end).
// It never stores a response with personal data: API calls (/v1/...) and any other request go to the network.
const VERSION = "shell-v3";
const SHELL = ["/", "/manifest.webmanifest", "/brand/logo-horizontal-morado.svg", "/icons/icono-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

const isStatic = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/icons/");

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/v1/")) return;

  if (request.mode === "navigate") {
    // Network first; offline, the cached start page opens and says there is no connection.
    event.respondWith(fetch(request).catch(() => caches.match("/").then((r) => r || Response.error())));
    return;
  }
  if (isStatic(url)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

// Push. The server sends generic texts, with no names nor what it is about, and they are shown as they come.
// From what else it brings, only a known screen and ids are used: never an address.
const OPEN = "/abrir";
const SCREENS = ["home", "notice", "announcement", "enrollment", "child", "document", "signature", "update-period", "renewal", "activity", "payments", "payment", "privacy"];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// Where nobody is halfway through writing something, so that window can be used to open another screen.
const RESTING = ["/", "/inicio", "/avisos", "/familia"];

const textOf = (value) => (typeof value === "string" ? value : "");
const idOf = (value) => (UUID.test(textOf(value)) ? value : undefined);

function saidBy(event) {
  try {
    const said = event.data.json();
    return said && typeof said === "object" ? said : {};
  } catch {
    return {};
  }
}

// After #, so that no server sees it. The page decides which screen it is, from its own closed list.
function addressOf(data) {
  const { screen, groupId, referenceId } = data && typeof data === "object" ? data : {};
  const place = new URLSearchParams({ screen: SCREENS.includes(screen) ? screen : "home" });
  if (idOf(groupId)) place.set("groupId", groupId);
  if (idOf(referenceId)) place.set("referenceId", referenceId);
  return `${OPEN}#${place}`;
}

self.addEventListener("push", (event) => {
  const { id, title, body, data } = saidBy(event);
  // A browser takes the permission away from an app that gets a push and shows nothing.
  event.waitUntil(
    self.registration.showNotification(textOf(title) || "mikraal", {
      body: textOf(body),
      // The same one again takes the place of the first.
      tag: idOf(id),
      icon: "/icons/icono-192.png",
      data: { address: addressOf(data) },
    }),
  );
});

async function open(address) {
  const windows = await self.clients.matchAll({ type: "window" });
  const resting = windows.find((w) => RESTING.includes(new URL(w.url).pathname));
  if (resting) {
    try {
      await resting.focus();
      if (await resting.navigate(address)) return;
    } catch {
      // Not one of this service worker's: in a new window.
    }
  }
  await self.clients.openWindow(address);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data?.address ?? addressOf()));
});
