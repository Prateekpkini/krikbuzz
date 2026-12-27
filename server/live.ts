import { WebSocketServer, WebSocket } from "ws";
import { Redis } from "ioredis";
import { Client as Listener } from "pg";
import type { Server } from "node:http";
import { env, query, history, allowed } from "./db.ts";
import type { Ball } from "../src/cricket.ts";
export const metrics = {
  connected: 0,
  resumes: 0,
  replayed: 0,
  suppressed: 0,
  sent: 0,
  lastSendMs: 0,
  commentMs: 0,
  modelErrors: 0,
  moderationErrors: 0,
  started: Date.now(),
};
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
const pub = env.REDIS_URL
  ? new Redis(env.REDIS_URL, { enableOfflineQueue: false })
  : null;
const sub = pub?.duplicate();
export const redis = () => pub?.status || "disabled";
type Client = { since: number; alive: boolean; queue?: Ball[] };
const clients = new Map<WebSocket, Client>();
function send(ws: WebSocket, data: unknown) {
  if (ws.readyState !== 1) return;
  if (ws.bufferedAmount > 1048576) return ws.terminate();
  ws.send(JSON.stringify(data));
}
function deliver(ws: WebSocket, c: Client, b: Ball) {
  if (b.seq <= c.since) {
    metrics.suppressed++;
    return;
  }
  if (b.seq !== c.since + 1) return ws.close(1013, "Resume");
  send(ws, { type: "ball", ...b });
  c.since = b.seq;
}
let head = 0,
  busy = false,
  dirty = false;
async function drain() {
  dirty = true;
  if (busy) return;
  busy = true;
  try {
    while (dirty) {
      dirty = false;
      const batch = await history(head, undefined, 256);
      for (const b of batch) {
        for (const [ws, c] of clients) {
          if (c.queue) {
            if (c.queue.length > 2048) ws.terminate();
            else c.queue.push(b);
          } else deliver(ws, c, b);
        }
        head = b.seq;
        metrics.sent++;
        metrics.lastSendMs = Date.now() - b.at;
      }
      if (batch.length === 256) dirty = true;
    }
  } catch (e) {
    console.error(e);
  } finally {
    busy = false;
  }
}
const source = crypto.randomUUID();
let listener: Listener | undefined;
function receive(data: string) {
  const m = JSON.parse(data);
  if (m.source !== source) local(m.event);
}
// Transaction poolers cannot retain LISTEN registrations.
async function listen() {
  if (listener || pub || !env.DATABASE_URL_UNPOOLED || !clients.size) return;
  const connection = new Listener({
    connectionString: env.DATABASE_URL_UNPOOLED,
  });
  listener = connection;
  const reset = () => {
    if (listener === connection) listener = undefined;
  };
  connection.on("error", reset);
  connection.on("end", reset);
  connection.on("notification", (msg) => {
    if (msg.payload) receive(msg.payload);
  });
  try {
    await connection.connect();
    await connection.query("listen krikbuzz_demo");
  } catch {
    reset();
    await connection.end().catch(() => {});
  }
}
function local(event: any) {
  if (event.type === "tick") void drain();
  else for (const ws of clients.keys()) send(ws, event);
}
export function publish(event: object) {
  local(event);
  if (pub?.status === "ready")
    void pub
      .publish("krikbuzz:demo", JSON.stringify({ source, event }))
      .catch(console.error);
  else if (!pub && env.DATABASE_URL_UNPOOLED) {
    const payload = JSON.stringify({ source, event });
    if (Buffer.byteLength(payload) < 7900)
      void query("select pg_notify('krikbuzz_demo',$1)", [payload]).catch(
        console.error,
      );
  }
}
export async function live(server: Server) {
  head = (await query("select seq from matches where id='demo'"))[0].seq;
  sub?.on("message", (_, data) => receive(data));
  if (sub) void sub.subscribe("krikbuzz:demo").catch(console.error);
  server.on("upgrade", (req, socket, buf) => {
    const { pathname, searchParams: p } = new URL(req.url!, "http://localhost");
    const since = Number(p.get("since") || 0);
    if (
      (pathname != "/ws" &&
        !(env.VERCEL === "1" && pathname === "/api/index")) ||
      p.get("matchId") !== "demo" ||
      !Number.isSafeInteger(since) ||
      since < 0 ||
      since > 2147483647 ||
      !allowed(req.headers.origin, req.headers.host)
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, buf, (ws) => {
      const c: Client = { since, alive: true, queue: [] };
      clients.set(ws, c);
      void listen();
      metrics.connected = clients.size;
      if (since) metrics.resumes++;
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        clients.delete(ws);
        if (!clients.size && listener) {
          void listener.end().catch(() => {});
          listener = undefined;
        }
        metrics.connected = clients.size;
      });
      ws.on("pong", () => (c.alive = true));
      async function replay() {
        const mark = head;
        while (c.since < mark && ws.readyState === 1) {
          const batch = await history(
            c.since,
            undefined,
            Math.min(128, mark - c.since),
          );
          if (!batch.length) throw Error("Missing history");
          for (const b of batch) {
            deliver(ws, c, b);
            metrics.replayed++;
          }
          while (ws.bufferedAmount > 262144 && ws.readyState === 1)
            await new Promise((r) => setTimeout(r, 15));
        }
        for (const b of c.queue!) deliver(ws, c, b);
        delete c.queue;
      }
      void replay().catch(() => ws.terminate());
    });
  });
  const poll = setInterval(drain, 450);
  const ping = setInterval(() => {
    void listen();
    for (const [ws, c] of clients) {
      if (!c.alive) ws.terminate();
      else {
        c.alive = false;
        ws.ping();
      }
    }
  }, 15000);
  return () => {
    clearInterval(poll);
    clearInterval(ping);
    for (const ws of clients.keys()) ws.terminate();
    pub?.disconnect();
    sub?.disconnect();
    void listener?.end();
    wss.close();
  };
}
