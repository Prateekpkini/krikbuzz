import { teams, rate, overs, type Ball } from "./cricket.ts";
export function line(b: Ball) {
  const name = teams[b.innings - 1].players[b.batter];
  return (
    teams[2 - b.innings].players[b.bowler] +
    " to " +
    name +
    ", " +
    {
      W: "bowled! Stumps down.",
      nb: "no-ball. Free hit coming.",
      wd: "wide. One extra.",
      0: "no run.",
      4: "FOUR! Finds the boundary.",
      6: "SIX! Over the rope.",
      1: "one run.",
      2: "two runs.",
      3: "three runs.",
    }[b.outcome]
  );
}
export function batting(bs: Ball[], id: number) {
  const faced = bs.filter((b) => b.batter === id && !b.extra);
  const runs = faced.reduce((r, b) => r + b.runs, 0);
  return {
    runs,
    balls: faced.length,
    fours: faced.filter((b) => b.runs === 4).length,
    sixes: faced.filter((b) => b.runs === 6).length,
    sr: faced.length ? ((runs * 100) / faced.length).toFixed(1) : "–",
  };
}
export function grouped(bs: Ball[]) {
  const map = new Map<number, Ball>();
  for (const b of bs) map.set(b.over, b);
  return [...map.values()];
}
export function facts(bs: Ball[]) {
  const b = bs.at(-1)!,
    s = b.s,
    t = teams[s.innings - 1];
  const peak = grouped(bs).sort((a, b) => b.total - a.total)[0];
  const top = t.players
    .map((name, i) => ({ name, ...batting(bs, i) }))
    .sort((a, b) => b.runs - a.runs)[0];
  const last = bs.filter((b) => !b.extra).slice(-12)[0] || bs[0];
  const wicket = bs.findLast((b) => b.outcome === "W");
  return [
    t.name +
      " " +
      s.runs +
      "/" +
      s.wickets +
      " in " +
      overs(s.legal) +
      " overs. Run rate " +
      rate(s.runs, s.legal) +
      ". " +
      (s.result ||
        (s.first
          ? "Target " +
            (s.first.runs + 1) +
            ", need " +
            (s.first.runs + 1 - s.runs) +
            " from " +
            (120 - s.legal) +
            "."
          : "")) +
      " #" +
      b.seq,
    "Leading scorer " +
      top.name +
      " has " +
      top.runs +
      " off " +
      top.balls +
      " balls. #" +
      b.seq,
    "Most productive over so far is over " +
      peak.over +
      " with " +
      peak.total +
      " runs. #" +
      peak.seq,
    "Since delivery #" +
      last.seq +
      " (inclusive), " +
      (s.runs - last.s.runs + last.runs) +
      " runs and " +
      (s.wickets - last.s.wickets + Number(last.outcome === "W")) +
      " wickets. #" +
      b.seq,
    wicket ? line(wicket) + " #" + wicket.seq : "No wickets yet. #" + b.seq,
    "Boundaries " +
      bs.filter((x) => x.runs >= 4).length +
      ". Current partnership " +
      s.partnership +
      ". #" +
      b.seq,
    ...t.players.map((name, i) => {
      const p = batting(bs, i);
      return (
        name + " scored " + p.runs + " from " + p.balls + " balls. #" + b.seq
      );
    }),
  ];
}
