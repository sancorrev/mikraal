import { expect, type Page } from "@playwright/test";
import { BREZO, FAMILY, reachDetails } from "./account-helpers";

/** The example of docs/diseno/app/pantallas: invented people. */
export const NORA = { name: "Nora", surnames: "Vidal Molina", birthDate: "2014-05-14" };
export const CARLA = { name: "Carla", surnames: "Molina Ruiz" };
export const SERGIO = { name: "Sergio", surnames: "Vidal Peña", email: "sergio.vidal@example.com" };

const SECTIONS = [
  { type: "squirrels", name: "Ardillas", minAge: 4, maxAge: 5 },
  { type: "beavers", name: "Castores", minAge: 6, maxAge: 7 },
  { type: "cubs", name: "Manada", minAge: 8, maxAge: 11 },
  { type: "troop", name: "Tropa", minAge: 12, maxAge: 14 },
  { type: "ventures", name: "Esculta", minAge: 15, maxAge: 16 },
  { type: "rovers", name: "Clan", minAge: 17, maxAge: 21 },
];

async function call(page: Page, method: string, path: string, data?: unknown) {
  const response = await page.request.fetch(`/fake${path}`, { method, data, headers: FAMILY });
  if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()}`);
  return response.status() === 204 ? undefined : response.json();
}

/** Signed in as Carla Molina Ruiz (with an invented address of its own). */
export async function signedInAsCarla(page: Page) {
  await page.goto("/simulador");
  await reachDetails(page);
  await call(page, "PATCH", "/v1/access/me", { ...CARLA, language: "es-ES" });
}

/** From «Pedir plaza» of Brezo 214 to 08. */
export async function startApplication(page: Page) {
  await page.goto(`/solicitud/nueva?grupo=${BREZO}`);
  await page.waitForURL("**/solicitud/para-quien");
  await expect(page.getByRole("button", { name: "Seguir" })).toBeEnabled();
}

export interface Seed {
  step: string;
  member?: { name?: string; surnames?: string; birthDate?: string; siblingsInGroup?: string };
  guardians?: { name: string; surnames: string; relationship?: string; email?: string; isMe: boolean }[];
  siblings?: boolean;
  /** Also saved on the server, as «Seguir» would have done. */
  onServer?: boolean;
}

export const NORA_GUARDIANS = [
  { ...CARLA, relationship: "mother", isMe: true },
  { ...SERGIO, relationship: "father", isMe: false },
];

/**
 * Leaves an application in progress on this device, as the screens keep it (IndexedDB «mikraal», store «drafts»),
 * so a screen can be opened directly. Returns its id.
 */
export async function seedDraft(page: Page, seed: Seed) {
  const id = await page.evaluate(() => {
    const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  });
  const draft = {
    id,
    groupId: BREZO,
    forWhom: "child",
    member: seed.member ?? {},
    guardians: seed.guardians ?? [{ ...CARLA, isMe: true }],
  };
  const { account } = await call(page, "GET", "/v1/access/state");
  const local = {
    owner: account?.id,
    draft,
    group: { id: BREZO, name: "Grupo Scout Brezo 214", roundName: "2026–27", sections: SECTIONS },
    step: seed.step,
    siblings: seed.siblings ?? false,
  };
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("mikraal", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("drafts");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("drafts", "readwrite");
          tx.objectStore("drafts").put(value, "enrollment");
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    local,
  );
  if (seed.onServer) await call(page, "POST", "/v1/family/enrollments", draft);
  return id;
}

/** What this device keeps of the application, or undefined. */
export function readDraft(page: Page) {
  return page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open("mikraal", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("drafts");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction("drafts").objectStore("drafts").get("enrollment");
          request.onsuccess = () => {
            open.result.close();
            resolve(request.result);
          };
          request.onerror = () => reject(request.error);
        };
      }),
  );
}

/** Sends Nora's application without the screens, to open 14. */
export async function sentApplication(page: Page, member = NORA) {
  const id = await seedDraft(page, { step: "/solicitud/revisar", member, guardians: NORA_GUARDIANS, onServer: true });
  await call(page, "POST", `/v1/family/enrollments/${id}/submit`);
  return id;
}

export const listApplications = (page: Page) => call(page, "GET", "/v1/family/enrollments") as Promise<{ enrollments: { id: string; status: string }[] }>;

/** Moves a column of the wheel with the keyboard, as a screen reader's adjust gestures do. */
export async function adjust(page: Page, column: "Día" | "Mes" | "Año", steps: number) {
  const slider = page.getByRole("slider", { name: column });
  await slider.focus();
  for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? "ArrowRight" : "ArrowLeft");
}

/** The value a column of the wheel says it has. */
export const wheelValue = (page: Page, column: "Día" | "Mes" | "Año") =>
  page.getByRole("slider", { name: column }).getAttribute("aria-valuetext");
