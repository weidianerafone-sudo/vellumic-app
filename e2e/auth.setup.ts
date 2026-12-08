/** Signs in once and saves the session for the other tests (skipped without a test account). */
import { mkdirSync, writeFileSync } from "node:fs";
import { test as setup } from "@playwright/test";
import { hasAccount, signIn } from "./helpers";

const STATE = "e2e/.auth/state.json";

setup("sign in", async ({ page }) => {
  mkdirSync("e2e/.auth", { recursive: true });
  if (!hasAccount) {
    // Empty session: public tests still run, signed-in tests skip themselves.
    writeFileSync(STATE, JSON.stringify({ cookies: [], origins: [] }));
    return;
  }
  await signIn(page);
  await page.context().storageState({ path: STATE });
});
