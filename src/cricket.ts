export const teams = [
  {
    name: "India",
    code: "IND",
    players: [
      "R. Sharma",
      "S. Gill",
      "V. Kohli",
      "S. Yadav",
      "R. Pant",
      "H. Pandya",
      "R. Jadeja",
      "A. Patel",
      "K. Yadav",
      "J. Bumrah",
      "A. Singh",
    ],
  },
  {
    name: "Australia",
    code: "AUS",
    players: [
      "T. Head",
      "M. Marsh",
      "J. Inglis",
      "G. Maxwell",
      "M. Stoinis",
      "T. David",
      "A. Hardie",
      "P. Cummins",
      "M. Starc",
      "A. Zampa",
      "J. Hazlewood",
    ],
  },
];
export const overs = (n: number) => Math.floor(n / 6) + "." + (n % 6);
export const rate = (r: number, b: number) =>
  b ? ((6 * r) / b).toFixed(2) : "0.00";
export const buckets = ["0-5", "6-10", "11+"] as const;
export const points = (bucket: string, r: number) =>
  [10, 3, 0][
    Math.abs(
      buckets.findIndex((x) => x === bucket) - (r <= 5 ? 0 : r <= 10 ? 1 : 2),
    )
  ];
export type Outcome = "W" | "wd" | "nb" | 0 | 1 | 2 | 3 | 4 | 6;
export function draw(): Outcome {
  const outcomes: Outcome[] = [
    "W",
    "wd",
    "nb",
    6,
    4,
    4,
    4,
    2,
    2,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ];
  return outcomes[Math.floor(Math.random() * outcomes.length)];
}
export function initial(
  cycle = 1,
  first?: { runs: number; wickets: number; legal: number },
) {
  return {
    cycle,
    innings: first ? 2 : 1,
    first,
    runs: 0,
    wickets: 0,
    legal: 0,
    extras: 0,
    striker: 0,
    other: 1,
    partnership: 0,
    overRuns: 0,
    free: false,
    ended: false,
    result: "",
  };
}
export type Score = ReturnType<typeof initial>;
export function next(s: Score) {
  return !s.ended
    ? s
    : s.first
      ? initial(s.cycle + 1)
      : initial(s.cycle, { runs: s.runs, wickets: s.wickets, legal: s.legal });
}
export function play(
  before: Score,
  outcome: Outcome,
  seq: number,
  at = Date.now(),
) {
  const s = { ...next(before) };
  const { innings, cycle, striker: batter } = s;
  const over = Math.floor(s.legal / 6) + 1,
    ball = (s.legal % 6) + 1,
    bowler = 10 - ((over - 1) % 5);
  if (s.free && outcome === "W") outcome = 0;
  const extra = outcome === "wd" || outcome === "nb",
    runs = extra ? 1 : Number(outcome) || 0;
  if (extra) s.extras++;
  else s.legal++;
  if (outcome !== "wd") s.free = outcome === "nb";
  s.runs += runs;
  s.overRuns += runs;
  s.partnership += runs;
  if (outcome === "W") {
    s.wickets++;
    s.striker = s.wickets + 1;
    s.partnership = 0;
  }
  function rotate() {
    [s.striker, s.other] = [s.other, s.striker];
  }
  if (!extra && runs % 2) rotate();
  const complete = !extra && ball === 6,
    total = s.overRuns;
  if (complete) {
    rotate();
    s.overRuns = 0;
  }
  s.ended =
    s.legal === 120 || s.wickets === 10 || (!!s.first && s.runs > s.first.runs);
  if (s.ended && s.first) {
    const diff = s.first.runs - s.runs;
    s.result =
      diff === 0
        ? "Match tied"
        : diff > 0
          ? "India won by " + diff + " run" + (diff === 1 ? "" : "s")
          : "Australia won by " +
            (10 - s.wickets) +
            " wicket" +
            (s.wickets === 9 ? "" : "s");
  }
  return {
    seq,
    at,
    cycle,
    innings,
    over,
    ball,
    batter,
    bowler,
    outcome,
    runs,
    extra,
    complete,
    total,
    s,
    angle: Math.round(Math.random() * 360),
  };
}
export type Ball = ReturnType<typeof play> & {
  comment?: string;
  status?: string;
};
