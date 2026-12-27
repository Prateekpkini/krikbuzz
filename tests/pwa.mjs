import { chromium, expect } from "@playwright/test";
const base = process.env.BASE || "http://localhost:3000";
const ctx = await chromium.launchPersistentContext("", {
  permissions: ["notifications"],
  channel: process.env.CI ? "chromium" : "chrome",
});
try {
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: "What is the score?" }]] });
        this.onend();
      }
    };
  });
  await page.goto(base);
  await expect(page.locator(".ok")).toBeVisible({ timeout: 16000 });
  await page.getByLabel("Voice input").click();
  await expect(page.getByLabel("Ask a question")).toHaveValue(
    "What is the score?",
  );
  const client = await ctx.newCDPSession(page);

  const registration = new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Service worker registration timed out")),
      15000,
    );
    client.on(
      "ServiceWorker.workerRegistrationUpdated",
      ({ registrations }) => {
        for (const r of registrations)
          if (!r.isDeleted) {
            clearTimeout(timer);
            resolve(r.registrationId);
          }
      },
    );
  });
  await client.send("ServiceWorker.enable");
  await page.reload();
  const registrationId = await registration;
  const errors = await client.send("Page.getInstallabilityErrors");
  console.log("Manifest checks", errors);
  expect(errors.installabilityErrors).toHaveLength(0);
  for (let i = 0; i < 2; i++) {
    await client.send("ServiceWorker.deliverPushMessage", {
      origin: base,
      registrationId,
      data: JSON.stringify({ seq: 123, text: "Test dismissal" }),
    });
    await page.waitForTimeout(700);
  }
  const count = await page.evaluate(async () => {
    const worker = await navigator.serviceWorker.ready;
    const notifications = await worker.getNotifications({ tag: "wicket-123" });
    notifications.forEach((n) => n.close());
    return notifications.length;
  });
  expect(count).toBe(1);
  console.log("Mock speech input and synthetic push deduplication passed");
} finally {
  await ctx.close();
}
