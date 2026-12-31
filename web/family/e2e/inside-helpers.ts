import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import type { FamilyName } from "../lib/fake/family/names";
import { FAMILY, reachDetails } from "./account-helpers";
import { CARLA } from "./application-helpers";

/** The invented families of lib/fake/family: opaque ids, as in the addresses. */
const id = (n: number) => `0193f1a0-0000-7000-a000-${String(n).padStart(12, "0")}`;
export const NORA = id(1);
export const MARIO = id(2);
export const HEALTH_CARD = id(101);
export const IDENTITY = id(102);
export const IMAGE_RIGHTS = id(103);
export const GROUP_RULES = id(104);

/** 33: the announcement that asks for a confirmation, another one with its time, and the notices of two sections. */
export const ANNOUNCEMENT = id(701);
export const ASSEMBLY = id(702);
export const TROOP_NOTICE = id(711);
export const CUBS_NOTICE = id(712);

/** 35 to 38: the activities of lib/fake/family, and where each one is. */
export const OUTING = id(753);
export const PLANETARIUM = id(755);
export const ROUTE = id(756);
export const SALE = id(758);
export const CHRISTMAS = id(759);
export const TROOP_MEETING = id(752);
export const activityAt = (activity: string, rest = "") => `/calendario/${activity}${rest}`;
/** What the group, or time, does with an activity meanwhile. */
export const meanwhile = (page: Page, activity: { id: string; free?: number; place?: string; cancel?: boolean; close?: boolean; expire?: boolean }) => call(page, "POST", "/v1/dev/family", { activity });

export const SOFIA = id(3);
/** Sofía's parents, who may act on her behalf. */
export const ANA = id(23);
export const LUIS = id(24);
/** Invitations: Carla's to Brezo 214, Sofía's, one she is too young for, one to another group, and those that no longer work. */
export const INVITATION = id(901);
export const HOLDER_INVITATION = id(902);
export const TOO_YOUNG = id(903);
export const OTHER_GROUP_INVITATION = id(904);
export const EXPIRED = id(911);
export const USED = id(912);
export const CANCELLED = id(913);
export const OTHER_EMAIL = id(914);
export const SOFIA_PRIETO = { name: "Sofía", surnames: "Prieto Lara" };
export const invitationPlace = (invitation: string) => `/invitaciones/${invitation}`;

export const documents = (child: string) => `/familia/${child}/documentos`;
export const documentPlace = (child: string, type: string) => `${documents(child)}/${type}`;

export async function call<T = unknown>(page: Page, method: string, path: string, data?: unknown): Promise<T> {
  const response = await page.request.fetch(`/fake${path}`, { method, data, headers: FAMILY });
  if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
  return (response.status() === 204 ? undefined : await response.json()) as T;
}

/** Signed in with an address of its own and one of the invented families. */
export async function inside(page: Page, family: FamilyName, person: { name: string; surnames: string } = CARLA) {
  await page.goto("/simulador");
  await reachDetails(page);
  await call(page, "PATCH", "/v1/access/me", { ...person, language: "es-ES" });
  await call(page, "POST", "/v1/dev/family", { family });
}

const SAMPLES = join(__dirname, "../../../bruno/samples");
export const photo = (name = "IMG_Nora_Vidal.jpg") => ({ name, mimeType: "image/jpeg", buffer: readFileSync(join(SAMPLES, "health-card-photo.jpg")) });
export const pdf = () => ({ name: "dni-nora.pdf", mimeType: "application/pdf", buffer: readFileSync(join(SAMPLES, "identity-document.pdf")) });

export const addPages = (page: Page, ...files: { name: string; mimeType: string; buffer: Buffer }[]) => page.getByTestId("files").setInputFiles(files);

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** WCAG 2.2 AA and, on a whole screen, axe's good practices too: one main title, landmarks. */
export async function noViolations(page: Page, whole = true) {
  const result = await new AxeBuilder({ page }).withTags(whole ? [...WCAG, "best-practice"] : WCAG).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

/** Everything that is pressed measures 48 or more each way. A field is pressed on it or on its name. */
export const smallTargets = (page: Page) =>
  page.evaluate(() => {
    const boxOf = (e: HTMLElement) => {
      const boxes = [e, ...((e as HTMLInputElement).labels ?? [])].map((x) => x.getBoundingClientRect());
      const [left, top] = [Math.min(...boxes.map((b) => b.left)), Math.min(...boxes.map((b) => b.top))];
      return { width: Math.max(...boxes.map((b) => b.right)) - left, height: Math.max(...boxes.map((b) => b.bottom)) - top };
    };
    return [...document.querySelectorAll<HTMLElement>("a[href], button, input, [role=radio], [role=checkbox], [role=switch]")]
      .filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0)
      .map((e) => ({ name: e.getAttribute("aria-label") ?? e.textContent ?? e.tagName, box: boxOf(e) }))
      .filter(({ box }) => box.width < 47.9 || box.height < 47.9)
      .map(({ name, box }) => `${name}: ${Math.round(box.width)}×${Math.round(box.height)}`);
  });

export const PERIOD = id(601);
export const reviewPlace = `/revisar/${PERIOD}`;
export const healthPlace = (whose: string) => `/familia/${whose}/salud`;

/** Everything the browser has written down on its own: storage, databases, caches, the address, the title and the state of the history. */
export const writtenDown = (page: Page) =>
  page.evaluate(async () => {
    const databases = await Promise.all(
      (await indexedDB.databases()).map(
        ({ name }) =>
          new Promise<unknown[]>((resolve, reject) => {
            const open = indexedDB.open(name!);
            open.onerror = () => reject(open.error);
            open.onsuccess = async () => {
              const db = open.result;
              const all = await Promise.all(
                [...db.objectStoreNames].map(
                  (store) =>
                    new Promise<unknown>((done, fail) => {
                      const read = db.transaction(store).objectStore(store).getAll();
                      read.onsuccess = () => done(read.result);
                      read.onerror = () => fail(read.error);
                    }),
                ),
              );
              db.close();
              resolve(all);
            };
          }),
      ),
    );
    const cached: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) cached.push(request.url, await (await cache.match(request))!.clone().text());
    }
    return [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage }), JSON.stringify(databases), ...cached, location.href, document.title, JSON.stringify(history.state), document.cookie].join("\n");
  });

/** 39 to 42: the payments of lib/fake/family. */
export const PAYMENT = { nora: id(801), mario: id(802), outing: id(803), scarf: id(804), enrolNora: id(805) };
export const paymentAt = (payment: string, rest = "") => `/pagos/${payment}${rest}`;
/** «plazos»: the second and third parts of a fee, and the two of a camp. */
export const PART = { fee2: id(862), fee3: id(863), fee1: id(861), camp1: id(871), camp2: id(872) };
/** 49 to 51: what can be ordered. */
export const ORDER_FORM = id(901);
export const ORDER_PAYMENT = id(922);
export const formAt = (rest = "") => `/pagos/pedidos/${ORDER_FORM}${rest}`;
/** What the group, or the other person of the family, does with what can be ordered meanwhile. Not in the contract. */
export const orderMeanwhile = (page: Page, order: { close?: boolean; price?: number; orderFor?: string }) => call(page, "POST", "/v1/dev/family", { order: { id: ORDER_FORM, ...order } });
/** What the treasury, or the other person of the family, does with a payment meanwhile. */
export const treasuryDoes = (page: Page, payment: { id: string; reject?: string; verify?: boolean; sentByOther?: boolean }) => call(page, "POST", "/v1/dev/family", { payment });
export const chooseProof = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) => page.getByTestId("files").setInputFiles(file);

/** 43 to 48. */
export const PRIVACY = "/familia/privacidad";
export const REQUEST = id(951);
export const leaveAt = (person: string) => `${PRIVACY}/baja/${person}`;
/** What the group answers to the request that is waiting. Not in the contract. */
export const groupAnswers = (page: Page, privacy: { reject?: string; accept?: string }) => call(page, "POST", "/v1/dev/family", { privacy });
