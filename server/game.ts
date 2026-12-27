import {
  initial,
  next,
  play,
  draw,
  buckets,
  points,
  type Ball,
} from "../src/cricket.ts";
import { query, transaction } from "./db.ts";
import { publish } from "./live.ts";
import { fail, required, identity } from "./auth.ts";
import type { Express } from "express";
import { z } from "zod";
const lock = "select * from matches where id='demo' for update";
export const match = async () =>
  (await query("select id,seq,snapshot from matches where id='demo'"))[0];
export async function tick(force = false) {
  const event = await transaction(async (q) => {
    const [m] = await q(lock);
    const at = Date.now();
    if (!force && at - Number(m.tick) < 2200) return;
    const b = play(m.snapshot || initial(), draw(), m.seq + 1, at);
    await q(
      "insert into balls(match,seq,cycle,event) values('demo',$1,$2,$3)",
      [b.seq, b.cycle, JSON.stringify(b)],
    );
    await q("update matches set snapshot=$1,seq=$2,tick=$3 where id='demo'", [
      JSON.stringify(b.s),
      b.seq,
      at,
    ]);
    if (b.complete || b.s.ended) {
      for (const bucket of buckets)
        await q(
          "update predictions set points=$1 where match='demo' and cycle=$2 and innings=$3 and over_no=$4 and bucket=$5 and points is null",
          [points(bucket, b.total), b.cycle, b.innings, b.over, bucket],
        );
      if (b.s.ended)
        await q(
          "delete from predictions where match='demo' and cycle=$1 and innings=$2 and over_no>$3",
          [b.cycle, b.innings, b.over],
        );
    }
    return b as Ball;
  });
  if (event) {
    publish({ type: "tick" });
    if (event.complete || event.s.ended)
      publish({ type: "leaderboard", leaderboard: await board() });
  }
  return event;
}
const board = () =>
  query(
    "select id,name,sum(points)::int as points from predictions join fans on id=fan where match='demo' and points is not null group by id order by points desc,id limit 100",
  );
export function arena(app: Express) {
  const path = "/api/matches/demo/";
  app.get(path + "leaderboard", async (_, res) =>
    res.json({ leaderboard: await board() }),
  );
  app.get(path + "predictions", async (req, res) => {
    const user = await identity(req);
    const history = user
      ? await query(
          "select cycle,innings,over_no as over,bucket,points from predictions where match='demo' and fan=$1 order by cycle desc,innings desc,over_no desc limit 100",
          [user.id],
        )
      : [];
    const counts = await query(
      "select p.cycle,innings,over_no as over,bucket,count(*)::int as n from predictions p join matches m on p.match=m.id where m.id='demo' and cycle=(m.snapshot->>'cycle')::int group by 1,2,3,4",
    );
    res.json({ history, counts });
  });
  app.post(path + "predictions", required, async (req, res) => {
    const { innings, over, bucket, cycle } = z
      .object({
        innings: z.int().min(1).max(2),
        over: z.int().min(1).max(20),
        bucket: z.enum(buckets),
        cycle: z.int().optional(),
      })
      .parse(req.body);
    await transaction(async (q) => {
      const [m] = await q(lock);
      const s = next(m.snapshot || initial());
      if (
        (cycle && cycle !== s.cycle) ||
        innings < s.innings ||
        (innings === s.innings && (over - 1) * 6 < s.legal) ||
        (m.snapshot &&
          !m.snapshot.ended &&
          innings === s.innings &&
          over <= Math.floor(s.legal / 6) + 1 &&
          s.legal % 6 === 0 &&
          s.overRuns > 0)
      )
        fail(409, "Over locked");
      const rows = await q(
        "insert into predictions values('demo',$1,$2,$3,$4,$5,null) on conflict do nothing returning bucket",
        [s.cycle, innings, over, res.locals.user.id, bucket],
      );
      if (!rows.length) fail(409, "Already predicted");
    });
    publish({ type: "prediction" });
    res.json({ innings, over, bucket });
  });
}
