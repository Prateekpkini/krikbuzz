import WebSocket from "ws";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:3000";
const n = Number(process.env.CLIENTS || 50);
const latest = async () =>
  (await (await fetch(base + "/api/matches")).json()).matches[0].seq;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const start = await latest(),
  latency = [];
let duplicates = 0,
  ordering = 0;
const clients = Array.from({ length: n }, () => ({
  seq: start,
  seen: new Set(),
}));
function connect(c, replayUntil) {
  const url = (
    process.env.SECOND && clients.indexOf(c) % 2 ? process.env.SECOND : base
  ).replace(/^http/, "ws");
  c.ws = new WebSocket(url + "/ws?matchId=demo&since=" + c.seq);
  c.ws.on("message", (raw) => {
    const b = JSON.parse(raw);
    if (b.type !== "ball") return;
    if (c.seen.has(b.seq)) duplicates++;
    if (b.seq !== c.seq + 1) ordering++;
    c.seen.add(b.seq);
    c.seq = b.seq;
    if (b.seq > replayUntil) latency.push(Date.now() - b.at);
  });
}
clients.forEach((c) => connect(c, start));
await wait(7800);
clients.forEach((c) => c.ws.close());
await wait(5300);
const resume = await latest();
clients.forEach((c) => connect(c, resume));
await wait(10300);
const stop = await latest();
await wait(900);
clients.forEach((c) => c.ws.close());
const { balls } = await (
  await fetch(base + "/api/matches/demo/balls?since=" + start)
).json();
const missed = clients.reduce(
  (sum, c) =>
    sum + balls.filter((b) => b.seq <= stop && !c.seen.has(b.seq)).length,
  0,
);
latency.sort((a, b) => a - b);
const pct = (p) => latency[Math.ceil((p * latency.length) / 100) - 1];
console.log(
  JSON.stringify({
    n,
    start,
    resume,
    stop,
    missed,
    duplicates,
    ordering,
    samples: latency.length,
    p50: pct(50),
    p95: pct(95),
    p99: pct(99),
    max: pct(100),
  }),
);
assert.ok(
  stop >= start + 7 &&
    latency.length >= n * 4 &&
    missed + duplicates + ordering === 0 &&
    pct(100) < 1000,
);
