import type { Page } from "@playwright/test";

// Also for the tests against the real backend.

/** One of the filters over a list: «Sección». */
export const filter = (page: Page, label: string) => page.locator("main").getByRole("button", { name: new RegExp(`^${label} `) });

/** The choices of a filter that is open. */
export const choices = (page: Page, label: string) => page.getByRole("dialog", { name: label, exact: true }).getByRole("button");

export async function chooseFilter(page: Page, label: string, choice: string) {
  await filter(page, label).click();
  await choices(page, label).filter({ hasText: new RegExp(`^${choice}\\s*\\d*$`) }).click();
}

/** Which kind of request is on screen, with how many wait. The others are behind it. */
export const areaPicker = (page: Page) => page.locator("main").getByRole("button", { name: /^Tipo de solicitud/ });

export async function openAreas(page: Page) {
  await areaPicker(page).click();
  return page.getByRole("navigation", { name: "Tipos de solicitud" }).getByRole("link");
}

export async function goToArea(page: Page, name: string) {
  await (await openAreas(page)).filter({ hasText: name }).click();
}
