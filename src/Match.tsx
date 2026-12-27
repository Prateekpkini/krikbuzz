import { useEffect, useState } from "react";
import {
  History,
  Radio,
  ChevronLeft,
  ChevronRight,
  Activity,
  ChartNoAxesColumn,
  ArrowUpRight,
} from "lucide-react";
import { teams, rate, overs, type Ball } from "./cricket";
import { batting, grouped, line } from "./facts";
export function Hero({
  b,
  replay,
  live,
  open,
}: {
  b: Ball;
  replay: boolean;
  live: boolean;
  open: () => void;
}) {
  const s = b.s;
  return (
    <section className="hero">
      <div className="row meta">
        <b className="live">
          <Radio size={15} />
          {replay ? "REPLAY" : live ? "LIVE" : "SAVED"}
        </b>{" "}
        <span>
          T20 <span className="format">INTERNATIONAL </span>· MATCH {s.cycle}
        </span>
      </div>
      {[0, 1].map((i) => {
        const score = i === 0 ? s.first || s : s.first ? s : null;
        return (
          <div
            key={i}
            className={"team row " + (s.innings === i + 1 ? "active" : "")}
          >
            <img width="43" alt="" src={i ? "/au.svg" : "/in.svg"} />
            <strong>{teams[i].code}</strong>
            {score ? (
              <>
                <strong key={score.runs + "-" + score.wickets}>
                  {score.runs}/{score.wickets}
                </strong>
                <span>({overs(score.legal)} ov)</span>
              </>
            ) : (
              <span>Yet to bat</span>
            )}
          </div>
        );
      })}
      <div className="row situation">
        <b>
          {s.result ||
            (s.first
              ? "Australia need " +
                (s.first.runs + 1 - s.runs) +
                " from " +
                (120 - s.legal) +
                " balls"
              : s.ended
                ? "Innings break"
                : "India batting")}
        </b>
        <span>
          CRR <strong>{rate(s.runs, s.legal)}</strong>
        </span>
        {s.first && !s.ended && (
          <>
            <span>
              RRR{" "}
              <strong>{rate(s.first.runs + 1 - s.runs, 120 - s.legal)}</strong>
            </span>
            <span>
              Target <strong>{s.first.runs + 1}</strong>
            </span>
          </>
        )}
      </div>
      <button className="ghost" onClick={open}>
        <History /> {replay ? "Back to live" : "Time machine"}
      </button>
    </section>
  );
}
export function Replay({
  balls,
  i,
  go,
}: {
  balls: Ball[];
  i: number;
  go: (seq: number) => void;
}) {
  const seek = (n: number) =>
    go(balls[Math.max(0, Math.min(balls.length - 1, n))].seq);
  const [playing, play] = useState(false);
  const current = balls[i];
  const next = balls[i + 1]?.seq;
  useEffect(() => {
    if (!playing) return;
    if (!next || current.complete || current.s.ended) {
      play(false);
      return;
    }
    const id = setTimeout(() => go(next), 850);
    return () => clearTimeout(id);
  }, [playing, next, current.seq, go]);
  return (
    <section>
      <div className="row">
        <h2>Delivery #{balls[i].seq}</h2>
        <button onClick={() => seek(i - 1)} aria-label="Previous ball">
          <ChevronLeft />
        </button>
        <input
          aria-label="Replay delivery"
          type="range"
          min="0"
          max={balls.length - 1}
          value={i}
          onChange={(e) => seek(+e.target.value)}
        />
        <button aria-label="Next ball" onClick={() => seek(i + 1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="row wrap">
        <button
          onClick={() => {
            if (!playing)
              seek(
                balls.findIndex(
                  (x) =>
                    x.cycle === current.cycle &&
                    x.innings === current.innings &&
                    x.over === current.over,
                ),
              );
            play(!playing);
          }}
        >
          {playing ? "Pause" : "Play over"}
        </button>
        {["Previous over", "Last wicket", "Last boundary"].map((label, j) => {
          const idx = balls
            .slice(0, i)
            .findLastIndex((b) =>
              j === 0
                ? b.over !== balls[i].over
                : j === 1
                  ? b.outcome === "W"
                  : b.runs >= 4,
            );
          return (
            <button key={label} disabled={idx < 0} onClick={() => seek(idx)}>
              {label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
const dot = (b: Ball) => (
  <span key={b.seq} className={"dot d" + b.outcome}>
    {b.outcome || "•"}
  </span>
);
export function Card({ bs }: { bs: Ball[] }) {
  const b = bs.at(-1)!,
    s = b.s,
    over = bs.filter((x) => x.over === b.over),
    bowled = bs.filter((x) => x.bowler === b.bowler);
  const r = bowled.reduce((a, x) => a + x.runs, 0),
    n = bowled.filter((x) => !x.extra).length;
  return (
    <section className="card">
      <div className="row over">
        <b>Over {b.over}</b>
        <div className="row wrap">
          {over.map(dot)}
          {Array.from(
            { length: 6 - over.filter((x) => !x.extra).length },
            (_, i) => (
              <span className="dot blank" key={"e" + i} />
            ),
          )}
        </div>
        <strong>
          {b.total} {b.total === 1 ? "run" : "runs"}
        </strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>Batting</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
            <th>SR</th>
          </tr>
        </thead>
        <tbody>
          {[s.striker, s.other]
            .filter((id) => id < 11)
            .map((id) => {
              const p = batting(bs, id);
              return (
                <tr key={id}>
                  <td>
                    {teams[s.innings - 1].players[id]}
                    {id === s.striker && !s.ended && <em> *</em>}
                  </td>
                  <td>{p.runs}</td>
                  <td>{p.balls}</td>
                  <td>{p.fours}</td>
                  <td>{p.sixes}</td>
                  <td>{p.sr}</td>
                </tr>
              );
            })}
        </tbody>
        <thead>
          <tr>
            <th>Bowling</th>
            <th>O</th>
            <th>R</th>
            <th>W</th>
            <th>WD</th>
            <th>Eco</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{teams[2 - s.innings].players[b.bowler]}</td>
            <td>{overs(n)}</td>
            <td>{r}</td>
            <td>{bowled.filter((x) => x.outcome === "W").length}</td>
            <td>{bowled.filter((x) => x.outcome === "wd").length}</td>
            <td>{rate(r, n)}</td>
          </tr>
        </tbody>
      </table>
      <div className="foot row">
        Partnership <b>{s.partnership} runs</b> <span /> Extras{" "}
        <b>{s.extras}</b>
        {s.free && <em>Free hit</em>}
      </div>
    </section>
  );
}
export function Timeline({ bs, go }: { bs: Ball[]; go: (n: number) => void }) {
  const [filter, set] = useState("All");
  return (
    <section>
      <div className="row wrap">
        <h2>
          <Activity /> Commentary
        </h2>
        {["All", "Boundaries", "Wickets"].map((t) => (
          <button
            key={t}
            className={filter === t ? "selected" : ""}
            onClick={() => set(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="scroll">
        {bs
          .slice()
          .reverse()
          .filter(
            (b) =>
              filter === "All" ||
              (filter === "Wickets" ? b.outcome === "W" : b.runs >= 4),
          )
          .map((b) => (
            <button className="entry" key={b.seq} onClick={() => go(b.seq)}>
              <small>
                {b.over - 1}.{b.ball}
              </small>
              {dot(b)}
              <span>{b.comment || line(b)}</span>
            </button>
          ))}
        <small className="empty">No more deliveries</small>
      </div>
    </section>
  );
}
export function Momentum({ bs, more }: { bs: Ball[]; more?: () => void }) {
  const data = grouped(bs).slice(-10),
    max = Math.max(12, ...data.map((x) => x.total));
  return (
    <section>
      <div className="row">
        <h2>
          <ChartNoAxesColumn /> Runs per over
        </h2>
        {more && (
          <button onClick={more} aria-label="Open analytics">
            <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="bars">
        {data.map((x) => (
          <div key={x.seq}>
            <b>{x.total}</b>
            <i style={{ height: Math.max(2, (100 * x.total) / max) }} />
            <small>{x.over}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
