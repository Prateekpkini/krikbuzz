import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Express, Request, RequestHandler } from "express";
import { query, transaction, env } from "./db.ts";
export function fail(status: number, message: string): never {
  throw Object.assign(Error(message), { status });
}
export async function limit(key: string, count: number, ms: number) {
  await transaction(async (q) => {
    await q("insert into limits values($1,'[]') on conflict do nothing", [key]);
    const [{ hits }] = await q(
      "select hits from limits where key=$1 for update",
      [key],
    );
    const now = Date.now(),
      recent = hits.filter((t: number) => now - t < ms);
    if (recent.length >= count)
      fail(
        429,
        "Slow down. Try again in " +
          Math.ceil((recent[0] + ms - now) / 1000) +
          "s.",
      );
    await q("update limits set hits=$2 where key=$1", [
      key,
      JSON.stringify([...recent, now]),
    ]);
  });
}
const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((s) => Buffer.byteLength(s) <= 72),
});
const signup = credentials.extend({ name: z.string().trim().min(1).max(40) });
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export async function identity(req: Request) {
  const token = req.headers.authorization?.match(
    /^Bearer ([a-f0-9]{64})$/i,
  )?.[1];
  if (token)
    return (
      await query(
        "select id,name,role from fans join sessions on fan=id where digest=$1 and expires>now()",
        [digest(token)],
      )
    )[0];
}
export const required: RequestHandler = async (req, res, next) => {
  res.locals.user = await identity(req);
  if (!res.locals.user) fail(401, "Please sign in again.");
  next();
};
export const admin: RequestHandler = (_, res, next) => {
  if (res.locals.user.role !== "admin") fail(403, "Admin only");
  next();
};
export async function auth(app: Express) {
  app.post("/api/auth/logout", required, async (req, res) => {
    await query("delete from sessions where digest=$1", [
      digest(req.headers.authorization!.slice(7)),
    ]);
    res.json({ status: "ok" });
  });
  if (env.ADMIN_EMAIL || env.ADMIN_PASSWORD) {
    const { email, password } = credentials.parse({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    await query(
      "insert into fans(email,password,name,role) values($1,$2,'Operator','admin') on conflict do nothing",
      [email, await bcrypt.hash(password, 12)],
    );
  }
  for (const mode of ["signup", "login"])
    app.post("/api/auth/" + mode, async (req, res) => {
      await limit("auth:" + req.ip, 30, 60000);
      const { email, password } = credentials.parse(req.body);
      let user;
      if (mode === "signup") {
        const { name } = signup.parse(req.body);
        [user] = await query(
          "insert into fans(email,password,name) values($1,$2,$3) on conflict do nothing returning id,name,role",
          [email, await bcrypt.hash(password, 12), name],
        );
        if (!user) fail(409, "Email already registered");
      } else {
        const [row] = await query("select * from fans where email=$1", [email]);
        if (!row || !(await bcrypt.compare(password, row.password)))
          fail(401, "Incorrect email or password");
        user = { id: row.id, name: row.name, role: row.role };
      }
      const token = randomBytes(32).toString("hex");
      await query("insert into sessions(digest,fan) values($1,$2)", [
        digest(token),
        user.id,
      ]);
      res.json({ token, user });
    });
}
