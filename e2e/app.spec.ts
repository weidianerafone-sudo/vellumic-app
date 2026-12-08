/**
 * The main signed-in flows. Needs E2E_EMAIL / E2E_PASSWORD (a test account you made yourself).
 * Every item the tests create has a title starting with "E2E", and is deleted again at the end.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E_EMAIL, E2E_PASSWORD, english, expectNoSidewaysScroll, hasAccount, PNG_1PX, unique } from "./helpers";

test.skip(!hasAccount, "Set E2E_EMAIL and E2E_PASSWORD to run the signed-in tests.");
test.beforeEach(async ({ page }) => english(page));

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function openNewTask(page: Page, title: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "New event" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  return dialog;
}

const pill = (page: Page, title: string) => page.locator("[draggable], [data-touch-drag]").filter({ hasText: title }).first();

async function deleteTask(page: Page, title: string, scope: "one" | "following" = "one") {
  await pill(page, title).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  if (scope === "following") await dialog.getByRole("button", { name: "This and later repeats" }).click();
}

test("task with checklist: create, drag to another day, delete and undo", async ({ page }) => {
  const title = unique("task");
  const dialog = await openNewTask(page, title);
  await dialog.getByLabel("Add a step").fill("First step");
  await dialog.getByLabel("Add a step").press("Enter");
  await dialog.getByLabel("Add a step").fill("Second step");
  await dialog.getByLabel("Add a step").press("Enter");
  await expect(dialog.getByLabel("Step")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(pill(page, title)).toBeVisible();

  // Drag to another day in the same month (tomorrow, or yesterday at the end of the month).
  const today = new Date();
  const other = new Date(today);
  other.setDate(today.getDate() + (today.getDate() >= 28 ? -1 : 1));
  const target = page.locator(`[data-drop-day="${keyOf(other)}"]`).first();
  await pill(page, title).dragTo(target);
  await expect(target.getByText(title)).toBeVisible();

  // Delete, undo, then delete for real.
  await deleteTask(page, title);
  await expect(pill(page, title)).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(pill(page, title)).toBeVisible();
  await deleteTask(page, title);
  await expect(pill(page, title)).toBeHidden();
});

test("repeating task creates one copy per day", async ({ page }) => {
  const title = unique("repeat");
  const dialog = await openNewTask(page, title);
  await dialog.getByRole("combobox", { name: "Repeat" }).click();
  await page.getByRole("option", { name: "Every day" }).click();
  const create = dialog.getByRole("button", { name: /^Create \d+ tasks$/ });
  await expect(create).toBeVisible();
  await create.click();
  await expect(dialog).toBeHidden();
  expect(await page.locator("[draggable], [data-touch-drag]").filter({ hasText: title }).count()).toBeGreaterThan(1);
  // Clean up the whole series.
  await deleteTask(page, title, "following");
  await expect(pill(page, title)).toBeHidden();
});

test("journal: mood, writing and a photo", async ({ page }) => {
  await page.goto("/journal");
  const moods = page.getByRole("radiogroup", { name: "Mood" }).getByRole("radio");
  await moods.nth(3).click();
  await expect(moods.nth(3)).toHaveAttribute("aria-checked", "true");
  const box = page.getByLabel("Journal entry");
  await box.fill(`${unique("journal")} — written by the end-to-end test.`);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });
  await page.locator('input[type="file"]').first().setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: PNG_1PX });
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible({ timeout: 20_000 });
  // Survives a reload.
  await page.reload();
  await expect(page.getByLabel("Journal entry")).toHaveValue(/end-to-end test/);
  // Clean up.
  await page.getByRole("button", { name: "Remove photo" }).click();
  await page.getByLabel("Journal entry").fill("");
});

test("archive: create, pin, delete and undo", async ({ page }) => {
  const title = unique("moment");
  await page.goto("/archive");
  await page.getByRole("button", { name: "New item" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog).toBeHidden();
  const card = page.locator("article, li, div").filter({ hasText: title }).last();
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: "Pin to top" }).first().click();
  await page.getByPlaceholder("Search titles, notes or tags…").fill(title);
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText(title)).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(title).first()).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText(title)).toBeHidden();
});

test("switch language", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("radio", { name: "Bahasa Indonesia" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(page.getByRole("heading", { name: "Pengaturan" }).first()).toBeVisible();
  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("change password and change it back", async ({ page }) => {
  const temp = `${E2E_PASSWORD}-tmp9`;
  const change = async (from: string, to: string) => {
    await page.goto("/settings");
    await page.getByLabel("Current password").fill(from);
    await page.getByLabel("New password", { exact: true }).fill(to);
    await page.getByLabel("Repeat new password").fill(to);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Password changed")).toBeVisible({ timeout: 20_000 });
  };
  await change(E2E_PASSWORD, temp);
  await change(temp, E2E_PASSWORD);
});

test("wrong current password is refused", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Current password").fill("definitely-wrong-password");
  await page.getByLabel("New password", { exact: true }).fill("another-password-123");
  await page.getByLabel("Repeat new password").fill("another-password-123");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your current password is wrong.")).toBeVisible({ timeout: 20_000 });
});

test("forgot password sends a reset link", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await english(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByPlaceholder("Email").fill(E2E_EMAIL);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible({ timeout: 20_000 });
  await ctx.close();
});

test("delete account needs the email typed exactly", async ({ page }) => {
  await page.goto("/settings");
  const confirm = page.getByLabel(`Type “${E2E_EMAIL}” to confirm`);
  const button = page.getByRole("button", { name: "Delete account" });
  await expect(button).toBeDisabled();
  await confirm.fill("wrong@example.com");
  await expect(button).toBeDisabled();
  await confirm.fill(E2E_EMAIL);
  await expect(button).toBeEnabled();
  await confirm.fill(""); // never actually delete the shared test account
});

// Deleting a real account only runs with a separate throw-away account.
test("delete a throw-away account", async ({ browser }) => {
  const email = process.env.E2E_DELETE_EMAIL;
  const password = process.env.E2E_DELETE_PASSWORD;
  test.skip(!email || !password, "Set E2E_DELETE_EMAIL / E2E_DELETE_PASSWORD (an account that may be deleted).");
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  const { signIn } = await import("./helpers");
  await signIn(page, email, password);
  await page.goto("/settings");
  await page.getByLabel(`Type “${email}” to confirm`).fill(email!);
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/settings"), { timeout: 30_000 });
  await ctx.close();
});

const PAGES = ["/today", "/", "/journal", "/archive", "/insights", "/lab", "/reminders", "/search", "/settings", "/guide"];

for (const path of PAGES) {
  test(`accessibility: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });

  test(`layout 375 / 768 / 1280px: ${path}`, async ({ page }) => {
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expectNoSidewaysScroll(page);
    }
  });
}
