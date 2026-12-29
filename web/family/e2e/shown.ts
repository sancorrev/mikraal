import { expect, test, type Locator, type Page } from "@playwright/test";
import type { FamilyName } from "../lib/fake/family/names";
import { inside, noViolations, smallTargets } from "./inside-helpers";
import { cutTexts, settle } from "./screen-checks";

/** A screen inside the app, how to reach it and how it is compared with its reference. */

export const heading = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { name }).first()).toBeVisible();

export interface Shown {
  family: FamilyName;
  at: string;
  ready: string | RegExp;
  then?: (page: Page) => Promise<void>;
  /** The screenshot is of something still on its way. */
  halfway?: boolean;
  /** What says the present time, which no reference can hold. */
  now?: (page: Page) => Locator[];
  as?: { name: string; surnames: string };
  /** The day it is for the browser, where the screen says «Hoy». */
  on?: string;
  /** The address on screen: each test signs up with one of its own, which no reference can hold. */
  email?: string;
}
async function open(page: Page, { family, at, ready, then, halfway, as, email, on }: Shown) {
  await inside(page, family, as);
  if (email) {
    await page.route("**/v1/access/state", async (route) => {
      const answer = await route.fetch();
      await route.fulfill({ response: answer, json: { ...(await answer.json()), email } });
    });
  }
  if (on) await page.clock.setFixedTime(new Date(on));
  await page.goto(at);
  await heading(page, ready);
  await then?.(page);
  await settle(page, { halfway });
}

/** The three sizes of a screen, compared with its reference and checked. */
export function shoot(name: string, shown: Shown) {
  for (const [size, viewport] of [["390", { width: 390, height: 844 }], ["360", { width: 360, height: 740 }]] as const) {
    test(`${name} at ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, shown);
      await expect(page).toHaveScreenshot(`${name}-${size}.png`, { mask: shown.now?.(page) });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      expect(await smallTargets(page)).toEqual([]);
      expect(await cutTexts(page)).toEqual([]);
      // At the end of the page nothing is halfway under the bar: axe measures only what is seen of each target.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      if (size === "390") await noViolations(page);
    });
  }

  test(`${name} with text at 200 %`, async ({ page }) => {
    await open(page, shown);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await settle(page, shown);
    await expect(page).toHaveScreenshot(`${name}-letra-200.png`, { mask: shown.now?.(page) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect(await cutTexts(page)).toEqual([]);
  });
}
