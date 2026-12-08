/** Pages that work without an account: sign-in, sign-up, forgot password, welcome, privacy. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { english, expectNoSidewaysScroll } from "./helpers";

// These tests must not use the saved session.
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => english(page));

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login\?next=%2Ftoday/);
});

test("sign-up form checks the password before sending", async ({ page }) => {
  await page.goto("/login?mode=signup");
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await page.getByPlaceholder("Your name").fill("Test");
  await page.getByPlaceholder("Email").fill("someone@example.com");
  await page.getByPlaceholder("Password (8+ characters)").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  // Still on the form (nothing was sent) with an explanation.
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.getByText(/8/).first()).toBeVisible();
});

test("forgot password shows the reset form", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("wrong password shows an error, not a crash", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill("nobody-e2e@example.com");
  await page.getByPlaceholder("Password", { exact: true }).fill("not-the-password-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/login/);
});

test("language switch on the welcome page", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByRole("radio", { name: "ID" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await page.getByRole("radio", { name: "EN" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

for (const path of ["/welcome", "/login", "/privacy"]) {
  test(`accessibility: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });

  for (const width of [375, 768, 1280]) {
    test(`layout ${width}px: ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expectNoSidewaysScroll(page);
    });
  }
}
