import WebSocket from "ws";
import assert from "node:assert/strict";
import { once } from "node:events";
const base = process.env.BASE || "http://localhost:3000";
const n = Number(process.env.CLIENTS || 50);
const latest = async () =>
  (await (await fetch(base + "/api/matches")).json()).matches[0].seq;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function calibrate() {
  const samples = [];
  for (let i = 0; i < 5; i++) {
    const t = Date.now();
    const { now } = await (await fetch(base + "/api/time")).json();
    const rtt = Date.now() - t;
    samples.push({ rtt, offset: Math.round(now - t - rtt / 2) });
  }
  return samples.sort((a, b) => a.rtt - b.rtt)[0];
}
const clock = await calibrate();
const start = await latest(),
  latency = [];
let duplicates = 0,
  ordering = 0;
const clients = Array.from({ length: n }, () => ({
  seq: start,
  seen: new Set(),
}));
async function connect(c) {
  const url = (
    process.env.SECOND && clients.indexOf(c) % 2 ? process.env.SECOND : base
  ).replace(/^http/, "ws");
  c.ws = new WebSocket(url + "/ws?matchId=demo&since=" + c.seq);
  const connected = once(c.ws, "open", { signal: AbortSignal.timeout(20000) });
  let opened = Infinity;
  c.ws.on("message", (raw) => {
    const b = JSON.parse(raw);
    if (b.type !== "ball") return;
    if (c.seen.has(b.seq)) duplicates++;
    if (b.seq !== c.seq + 1) ordering++;
    c.seen.add(b.seq);
    c.seq = b.seq;
    if (b.at >= opened) latency.push(Date.now() + clock.offset - b.at);
  });
  await connected;
  opened = Date.now() + clock.offset;
}
await Promise.all(clients.map(connect));
await wait(7800);
clients.forEach((c) => c.ws.close());
await wait(5300);
const resume = await latest();
await Promise.all(clients.map(connect));
await wait(10300);
const stop = await latest();
const endClock = await calibrate();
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
    clock,
    endClock,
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
    balls.filter((b) => b.seq <= stop).length === stop - start &&
    Math.min(...latency) >= 0 &&
    missed + duplicates + ordering === 0 &&
    pct(100) < 1000,
);
