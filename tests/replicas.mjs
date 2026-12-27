import assert from "node:assert/strict";
import WebSocket from "ws";
import { once } from "node:events";
const base = process.env.BASE || "http://localhost:3000";
const second = process.env.SECOND || "http://localhost:3001";
const request = async (origin, path, body, token) =>
  fetch(origin + "/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
const name = "Fan" + Date.now();
const { token } = await (
  await request(base, "auth/signup", {
    name,
    email: name + "@example.com",
    password: crypto.randomUUID(),
  })
).json();
assert.ok(token);
const seq = (await (await fetch(second + "/api/matches")).json()).matches[0]
  .seq;
const ws = new WebSocket(
  second.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + seq,
);
try {
  await once(ws, "open");
  const received = new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error("Missing Redis chat event")),
      4000,
    );
    ws.on("message", (raw) => {
      const msg = JSON.parse(raw);
      if (msg.type === "chat" && msg.message.name === name) {
        clearTimeout(timeout);
        resolve(true);
      }
    });
  });
  const send = (origin) =>
    request(origin, "matches/demo/chat", { text: "Great shot!" }, token);
  assert.equal((await send(base)).status, 200);
  await received;
  const burst = await Promise.all(
    [base, second, base, second, base, second].map(send),
  );
  assert.deepEqual(
    burst.map((x) => x.status).sort(),
    [200, 200, 200, 200, 429, 429],
  );
  console.log("Replica publication, session sharing and rolling limit passed");
} finally {
  ws.close();
}
