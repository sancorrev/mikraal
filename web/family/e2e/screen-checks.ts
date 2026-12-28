import type { Page } from "@playwright/test";

/** Fonts loaded, nothing moving and no caret, for a screenshot. `halfway`: a request is left open on purpose. */
export async function settle(page: Page, { halfway = false } = {}) {
  if (!halfway) await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

/**
 * Text that goes out of its box or off the screen sideways. It looks at the text itself: a decoration that a
 * card clips on purpose (the feathers) is not a cut. The wheel's rows count too.
 */
export function cutTexts(page: Page) {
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
