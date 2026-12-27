import "node:process";
import express from "express";
import helmet from "helmet";
import { createServer } from "node:http";
import { z } from "zod";
import {
  query,
  env,
  migrate,
  history,
  closeDb,
  allowed,
  preview,
} from "./db.ts";
import { live, metrics, redis } from "./live.ts";
import { auth, admin, required, limit, fail } from "./auth.ts";
import { arena, tick, match } from "./game.ts";
import { ask, safe, comment, recover } from "./ai.ts";
import { notifications, notify } from "./push.ts";
import { publish } from "./live.ts";
const port = z.coerce
  .number()
  .int()
  .positive()
  .max(65535)
  .parse(env.PORT || 3000);
env.ORIGIN = new URL(env.ORIGIN || "http://localhost:" + port).origin;
await migrate();
const app = express();
const server = createServer(app);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "connect-src": ["'self'", env.ORIGIN.replace(/^http/, "ws")],
        "upgrade-insecure-requests": env.NODE_ENV === "production" ? [] : null,
      },
    },
  }),
);
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!allowed(req.headers.origin, req.headers.host))
    fail(403, "Origin denied");
  next();
});
app.use(express.json({ limit: "8kb" }));
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
app.get("/api/time", (_, res) => res.json({ now: Date.now() }));
await auth(app);
arena(app);
notifications(app);
const path = "/api/matches/demo/";
app.get("/api/matches", async (_, res) =>
  res.json({ matches: [await match()], preview }),
);
app.get(path + "balls", async (req, res) => {
  const since = z.coerce
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .parse(req.query.since ?? 0);
  const cycle = z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .parse(req.query.cycle);
  res.json({ balls: await history(since, cycle) });
});
app.get(path + "chat", async (_, res) =>
  res.json({
    messages: (
      await query(
        "select c.id,name,body as text,created from chat c join fans f on fan=f.id where match='demo' order by c.id desc limit 60",
      )
    ).reverse(),
  }),
);
app.post(path + "chat", required, async (req, res) => {
  const text = z.string().trim().min(1).max(280).parse(req.body?.text);
  const { id, name } = res.locals.user;
  await limit("chat:" + id, 5, 10000);
  if (!(await safe(text)))
    fail(
      422,
      env.GROQ_API_KEY
        ? "Message blocked"
        : "Restricted chat. Try Great shot! or Go India!",
    );
  const [msg] = await query(
    "insert into chat(match,fan,body) values('demo',$1,$2) returning id,created",
    [id, text],
  );
  const message = { ...msg, text, name };
  publish({ type: "chat", message });
  res.json({ message });
});
app.post(path + "ask", required, async (req, res) => {
  await limit("ask:" + res.locals.user.id, 12, 60000);
  const q = z.string().trim().min(1).max(250).parse(req.body?.question);
  const m = await match();
  const innings = /first innings/i.test(q) ? 1 : m.snapshot.innings;
  res.json({
    answer: await ask(
      q,
      (await history(0, m.snapshot.cycle)).filter((b) => b.innings === innings),
    ),
  });
});
async function simulate(force = false) {
  const b = await tick(force);
  if (b) {
    void comment(b).catch(console.error);
    void notify(b).catch(console.error);
  }
  return b;
}
app.post(path + "simulate", required, admin, async (_, res) =>
  res.json({ ball: await simulate(true) }),
);
app.get("/api/diagnostics", required, admin, async (_, res) => {
  const m = await match();
  res.json({
    ...metrics,
    seq: m.seq,
    eventsPerSecond: (metrics.sent * 1000) / (Date.now() - metrics.started),
    redis: redis(),
    database: "connected",
    lastTickAgeMs:
      Date.now() -
      Number((await query("select tick from matches where id='demo'"))[0].tick),
    ai: env.GROQ_API_KEY ? "configured" : "fallback",
  });
});
app.use(express.static("dist"));
app.use(((err, req, res, next) => {
  const status = err instanceof z.ZodError ? 400 : err.status || 500;
  if (status >= 500)
    console.error(JSON.stringify({ path: req.path, error: err.message }));
  res.status(status).json({
    error:
      status >= 500
        ? "Service unavailable"
        : status === 400
          ? "Check your input. Passwords need at least 8 characters."
          : err.message,
  });
}) as express.ErrorRequestHandler);
const cleanup = await live(server);
await simulate();
const timer = setInterval(() => void simulate().catch(console.error), 350);
const repair = setInterval(() => void recover().catch(console.error), 12000);
export default server;
if (env.VERCEL !== "1")
  server.listen(port, () =>
    console.log(JSON.stringify({ port, origin: env.ORIGIN })),
  );
for (const sig of ["SIGINT", "SIGTERM"])
  process.once(sig, () => {
    clearInterval(timer);
    clearInterval(repair);
    cleanup();
    server.close(() => void closeDb());
  });
