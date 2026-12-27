import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { generateVAPIDKeys } from "web-push";
const { publicKey, privateKey } = generateVAPIDKeys();
const email = "operator@example.org",
  password = crypto.randomUUID();
const port = process.env.TEST_PORT || "3419";
const app = spawn(process.execPath, ["--import", "tsx", "server/main.ts"], {
  env: {
    ...process.env,
    PORT: port,
    ORIGIN: "http://localhost:" + port,
    NODE_ENV: "test",
    DATA_DIR: "memory://",
    DATABASE_URL: "",
    REDIS_URL: "",
    GROQ_API_KEY: "",
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD: password,
    VAPID_PUBLIC: publicKey,
    VAPID_PRIVATE: privateKey,
    VAPID_CONTACT: "mailto:" + email,
  },
  windowsHide: true,
  stdio: ["ignore", "pipe", "inherit"],
});
const base = "http://localhost:" + port + "/api/";
try {
  await new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(Error("Startup timeout")), 20000);
    app.stdout.on("data", (d) => {
      if (String(d).includes('"port"')) {
        clearTimeout(id);
        resolve();
      }
    });
  });
  const login = await (
    await fetch(base + "auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
  ).json();
  assert.equal(login.user.role, "admin");
  const headers = {
    Authorization: "Bearer " + login.token,
    "Content-Type": "application/json",
  };
  const status = async () =>
    (await fetch(base + "diagnostics", { headers })).json();
  const before = await status();
  assert.equal(before.database, "connected");
  const r = await fetch(base + "matches/demo/simulate", {
    method: "POST",
    headers,
    body: "{}",
  });
  assert.ok((await r.json()).ball.seq > before.seq);
  assert.equal((await (await fetch(base + "push")).json()).key, publicKey);
  const endpoint = "https://fcm.googleapis.com/fcm/send/" + crypto.randomUUID();
  for (const remove of [false, true]) {
    const push = await fetch(base + "push", {
      method: "POST",
      headers,
      body: JSON.stringify({
        endpoint,
        keys: { auth: "test", p256dh: "test" },
        remove,
      }),
    });
    assert.equal((await push.json()).enabled, !remove);
  }
  console.log(
    "Admin permissions, simulation, diagnostics and subscription round trip passed",
  );
} finally {
  app.kill();
}
