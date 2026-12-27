import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({
  channel: process.env.CI ? "chromium" : "chrome",
});
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const btn = (name) => page.getByRole("button", { name, exact: true });
    const email = crypto.randomUUID() + "@example.com",
      password = crypto.randomUUID();
    await page.goto(process.env.BASE || "http://localhost:3000");
    await expect(page.locator(".ok")).toBeVisible();
    await btn("Time machine").click();
    await btn("Previous ball").click();
    const snap = await page.locator(".hero").innerText();
    await page.waitForTimeout(3100);
    expect(await page.locator(".hero").innerText()).toEqual(snap);
    await btn("Back to live").click();
    await btn("Sign in").click();
    await btn("Create account").click();
    await page.getByLabel("Name", { exact: true }).fill("Visitor");
    async function enter(name) {
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page
        .getByRole("dialog")
        .getByRole("button", { name, exact: true })
        .click();
      await expect(btn("Sign out")).toBeVisible();
    }
    await enter("Sign up");
    await btn("Sign out").click();
    await btn("Sign in").click();
    await enter("Sign in");
    await btn("Momentum").click();
    await expect(page.locator("[aria-live]")).toContainText("#");
    await btn("Fan Zone").click();
    await btn("Great shot!").click();
    await expect(page.locator(".scroll")).toContainText("Visitor");
    await btn("Predictions").click();
    const pick = page.locator(".picks button").first();
    await expect(pick).toBeEnabled({ timeout: 30000 });
    await pick.click();
    await expect(page.locator(".picks .selected")).toBeVisible();
    await expect(
      page.locator("section").filter({ hasText: "Leaderboard" }),
    ).toContainText("Visitor", { timeout: 48000 });
    await btn("Analytics").click();
    await expect(page.getByText("Shot map")).toBeVisible();
    await btn("Match Centre").click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator(".team").first()).toBeVisible();
    await expect(page.locator(".warn")).toBeVisible();
    await context.setOffline(false);
    await expect(page.locator(".ok")).toBeVisible({ timeout: 17000 });
    console.log("Journey passed", width);
    await context.close();
  }
} finally {
  await browser.close();
}
