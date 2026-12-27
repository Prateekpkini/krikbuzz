import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import type { Ball } from "../src/cricket.ts";
export const env = process.env;
if (env.NODE_ENV === "production" && (!env.DATABASE_URL || !env.ORIGIN))
  throw Error("Set DATABASE_URL and ORIGIN");
const pg = env.DATABASE_URL ? postgres(env.DATABASE_URL) : null;
const local = pg ? null : new PGlite(env.DATA_DIR || ".data");
type Query = (sql: string, p?: any[]) => Promise<any[]>;
type Client = { query: Function };
const embedded =
  (db: Client): Query =>
  async (s, p) =>
    (await db.query(s, p)).rows;
const remote =
  (db: postgres.Sql | postgres.TransactionSql): Query =>
  async (s, p) =>
    Array.from(await db.unsafe(s, p));
export const query = pg ? remote(pg) : embedded(local!);
export async function transaction<T>(
  task: (q: Query) => Promise<T>,
): Promise<T> {
  if (pg) return (await pg.begin((t) => task(remote(t)))) as T;
  return local!.transaction((t) => task(embedded(t)));
}
export async function migrate() {
  const sql = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  if (pg) await pg.unsafe(sql);
  else await local!.exec(sql);
}
export const closeDb = () => (pg ? pg.end() : local!.close());
export async function history(
  since: number,
  cycle?: number,
  limit = 2147483647,
): Promise<Ball[]> {
  const rows = await query(
    "select event,commentary,status from balls where match='demo' and seq>$1 and ($2::int is null or cycle=$2) order by seq limit $3",
    [since, cycle ?? null, limit],
  );
  return rows.map((r) => ({
    ...r.event,
    comment: r.commentary,
    status: r.status,
  }));
}
