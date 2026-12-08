import { expect, type Page } from "@playwright/test";

export const E2E_EMAIL = process.env.E2E_EMAIL ?? "";
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "";
export const hasAccount = !!(E2E_EMAIL && E2E_PASSWORD);

/** A title nobody else will have, so tests never touch real items. */
export const unique = (label: string) => `E2E ${label} ${Date.now().toString(36)}`;

/** Always start in English so the text selectors match. */
export async function english(page: Page) {
  await page.addInitScript(() => localStorage.setItem("vellumic-lang", "en"));
}

export async function signIn(page: Page, email = E2E_EMAIL, password = E2E_PASSWORD) {
  await english(page);
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
}

/** The page never scrolls sideways at this width. */
export async function expectNoSidewaysScroll(page: Page) {
  const wide = await page.evaluate(() => {
    // Only boxes that can actually scroll sideways count (clipped decorations are fine).
    const els = [document.documentElement, ...document.querySelectorAll<HTMLElement>("*")].filter(
      (el) => el === document.documentElement || ["auto", "scroll"].includes(getComputedStyle(el).overflowX),
    );
    const box = els.find((el) => el.scrollWidth > el.clientWidth + 1 && !el.matches("[data-scroll-x]"));
    if (!box) return [];
    // Name the elements that stick out, to make the failure easy to fix.
    const right = box.getBoundingClientRect().right;
    return [...box.querySelectorAll<HTMLElement>("*")]
      .filter((el) => el.getBoundingClientRect().right > right + 1)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)}`);
  });
  expect(wide, "page scrolls sideways").toEqual([]);
}

/** Tiny valid PNG (1×1) for photo uploads. */
export const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
