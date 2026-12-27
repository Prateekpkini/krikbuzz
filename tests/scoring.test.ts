import test from "node:test";
import assert from "node:assert/strict";
import { initial, play, next, overs, points } from "../src/cricket.ts";
test("illegal deliveries, free hit and end changes", () => {
  let s = initial();
  for (const x of ["nb", "wd", "W", 1, 0, 0, 0, 4] as const)
    s = play(s, x, 1).s;
  assert.deepEqual(
    [overs(s.legal), s.runs, s.extras, s.wickets, s.striker],
    ["1.0", 7, 2, 0, 0],
  );
});
test("all out then chase and reset", () => {
  let s = initial();
  for (let i = 0; i < 10; i++) s = play(s, "W", i).s;
  assert.equal(next(s).innings, 2);
  s = play(s, "wd", 11).s;
  assert.match(s.result, /10 wickets/);
  assert.equal(next(s).cycle, 2);
});
test("prediction edges", () =>
  assert.deepEqual(
    [0, 5, 6, 10, 11].map((n) => points("0-5", n)),
    [10, 10, 3, 3, 0],
  ));
