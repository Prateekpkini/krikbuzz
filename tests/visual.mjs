import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("docs", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await page.goto(process.env.BASE || "http://localhost:3000");
  await page.waitForSelector(".team", { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width > 600 ? 1030 : 920 });
    await page.screenshot({ path: "docs/" + width + ".jpg", quality: 85 });
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
  }
} finally {
  await browser.close();
}
