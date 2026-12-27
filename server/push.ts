import * as push from "web-push";
import { env, query } from "./db.ts";
import { required, limit } from "./auth.ts";
import { z } from "zod";
import type { Express } from "express";
import type { Ball } from "../src/cricket.ts";
import { line } from "../src/facts.ts";
const enabled = env.VAPID_PUBLIC && env.VAPID_PRIVATE && env.VAPID_CONTACT;
if (enabled)
  push.setVapidDetails(
    env.VAPID_CONTACT!,
    env.VAPID_PUBLIC!,
    env.VAPID_PRIVATE!,
  );
export function notifications(app: Express) {
  app.get("/api/push", (_, res) =>
    res.json({ key: enabled ? env.VAPID_PUBLIC : null }),
  );
  if (!enabled) return;
  app.post("/api/push", required, async (req, res) => {
    const id = res.locals.user.id;
    await limit("push:" + id, 10, 60000);
    const { endpoint, keys, remove } = z
      .object({
        endpoint: z
          .string()
          .max(2048)
          .regex(
            /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com)\//,
          ),
        keys: z.object({
          auth: z.string().max(128),
          p256dh: z.string().max(256),
        }),
        remove: z.boolean(),
      })
      .parse(req.body);
    if (remove)
      await query("delete from subscriptions where fan=$1 and endpoint=$2", [
        id,
        endpoint,
      ]);
    else
      await query(
        "insert into subscriptions values($1,$2,$3) on conflict(endpoint) do update set fan=$2,subscription=$3",
        [endpoint, id, JSON.stringify({ endpoint, keys })],
      );
    res.json({ enabled: !remove });
  });
}
export async function notify(b: Ball) {
  if (!enabled || b.outcome !== "W") return;
  for (const { subscription } of await query(
    "select subscription from subscriptions",
  )) {
    try {
      await push.sendNotification(
        subscription,
        JSON.stringify({ seq: b.seq, text: line(b) }),
        { TTL: 60, timeout: 4000 },
      );
    } catch (e: any) {
      if ([404, 410].includes(e.statusCode))
        await query("delete from subscriptions where endpoint=$1", [
          subscription.endpoint,
        ]);
    }
  }
}
