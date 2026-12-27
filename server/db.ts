import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import type { Ball } from "../src/cricket.ts";
export const env = process.env;
export const preview =
  env.VERCEL === "1" && !env.DATABASE_URL && env.KRIKBUZZ_PREVIEW === "1";
if (env.VERCEL_URL && !env.ORIGIN) env.ORIGIN = "https://" + env.VERCEL_URL;
export function allowed(origin: string | undefined, host: string | undefined) {
  return (
    !origin ||
    origin === env.ORIGIN ||
    (env.VERCEL === "1" && origin === "https://" + host)
  );
}
if (
  env.NODE_ENV === "production" &&
  !preview &&
  (!env.DATABASE_URL || !env.ORIGIN)
)
  throw Error("Set DATABASE_URL and ORIGIN");
const pg = env.DATABASE_URL
  ? new Pool({ connectionString: env.DATABASE_URL })
  : null;
pg?.on("error", (e) => console.error(e.message));
const local = pg
  ? null
  : new PGlite(preview ? "memory://" : env.DATA_DIR || ".data");
type Query = (sql: string, p?: any[]) => Promise<any[]>;
type Client = { query: Function };
const embedded =
  (db: Client): Query =>
  async (s, p) =>
    (await db.query(s, p)).rows;
export const query = embedded(pg ?? local!);
export async function transaction<T>(
  task: (q: Query) => Promise<T>,
): Promise<T> {
  if (pg) {
    const db = await pg.connect();
    try {
      await db.query("BEGIN");
      const value = await task(embedded(db));
      await db.query("COMMIT");
      return value;
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  }
  return local!.transaction((t) => task(embedded(t)));
}
export async function migrate() {
  const sql = readFileSync(
    env.VERCEL === "1"
      ? "server/schema.sql"
      : new URL("./schema.sql", import.meta.url),
    "utf8",
  );
  if (pg)
    await transaction(async (q) => {
      await q("SELECT pg_advisory_xact_lock(349410)");
      await q(sql);
    });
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
