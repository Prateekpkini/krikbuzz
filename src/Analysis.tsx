import { useState } from "react";
import { facts, batting } from "./facts";
import { teams, type Ball } from "./cricket";
import { Momentum } from "./Match";
export default function Analysis({ all }: { all: Ball[] }) {
  const b = all.at(-1)!,
    s = b.s,
    bs = all.filter((x) => x.innings === s.innings);
  const [angle, turn] = useState(0),
    [rr, toggle] = useState(false);
  const val = (x: Ball) =>
    rr ? (6 * x.s.runs) / Math.max(1, x.s.legal) : x.s.runs;
  const max = Math.max(...all.map(val), 1);
  const margin = s.first
    ? s.runs + (120 - s.legal) * 1.4 - s.first.runs
    : s.runs - s.legal * 1.4;
  const chance =
    s.ended && s.first
      ? s.first.runs === s.runs
        ? 50
        : s.runs > s.first.runs
          ? 100
          : 0
      : Math.round(
          100 / (1 + Math.exp(-(margin - 4 * (s.wickets - s.legal / 24)) / 18)),
        );
  return (
    <div className="grid">
      <div>
        <section>
          <div className="row">
            <h2>{rr ? "Run rate" : "Cumulative runs"}</h2>
            <button onClick={() => toggle(!rr)}>
              {rr ? "Runs" : "Run rate"}
            </button>
          </div>
          <p>India in green · Australia in gold</p>
          <svg
            viewBox="0 0 520 200"
            role="img"
            aria-label="Innings comparison by legal ball"
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <path
                  d={"M32 " + (10 + 40 * i) + "h480"}
                  stroke="var(--edge)"
                />
                <text x={0} y={15 + 40 * i} fill="currentColor" fontSize="12">
                  {Math.round((max * (4 - i)) / 4)}
                </text>
                <text
                  x={30 + i * 117}
                  y={190}
                  fill="currentColor"
                  fontSize="12"
                >
                  {i * 5}
                </text>
              </g>
            ))}
            {[1, 2].map((i) => (
              <polyline
                key={i}
                points={
                  "32,170 " +
                  all
                    .filter((x) => x.innings === i)
                    .map(
                      (x) =>
                        32 + x.s.legal * 4 + "," + (170 - (val(x) * 160) / max),
                    )
                    .join(" ")
                }
                fill="none"
                stroke={i === 1 ? "#5cc780" : "#e7ad2b"}
                strokeWidth="3"
              />
            ))}
          </svg>
        </section>
        <section>
          <h2>Innings {s.innings} · Highlights</h2>
          {facts(bs)
            .slice(0, 5)
            .map((x) => (
              <p key={x}>{x}</p>
            ))}
          <p>
            Dots{" "}
            {Math.round(
              (100 * bs.filter((x) => x.outcome === 0).length) /
                Math.max(1, s.legal),
            )}
            % · Boundaries{" "}
            {Math.round(
              (100 * bs.filter((x) => x.runs >= 4).length) /
                Math.max(1, s.legal),
            )}
            % of legal balls
          </p>
          {teams[s.innings - 1].players.map((name, id) => {
            const p = batting(bs, id);
            return p.balls ? (
              <p key={name} className="row">
                {name}
                <b>
                  {p.runs} ({p.balls}) · SR {p.sr}
                </b>
              </p>
            ) : null;
          })}
        </section>
      </div>
      <div>
        <section>
          <h2>
            {teams[s.innings - 1].code} win estimate · {chance}%
          </h2>
          <p>
            Heuristic based on 8.4 runs per over and a four-run penalty per
            wicket above par. Ties shown at 50%.
          </p>
        </section>
        <Momentum bs={bs} />
        <section>
          <h2>Shot map</h2>
          <p>Simulated directions · Gold marks boundaries</p>
          <svg
            viewBox="-110 -110 220 220"
            role="img"
            aria-label="Simulated wagon wheel"
          >
            <g transform={"rotate(" + angle + ")"}>
              <circle r="100" fill="#205539" stroke="#95be79" />
              <circle r="55" strokeDasharray="3" fill="none" stroke="#80ac88" />
              <rect x="-6" y="-18" width="12" height="36" fill="#ddc999" />
              {bs
                .filter((x) => !x.extra && x.runs)
                .map((x) => (
                  <path
                    key={x.seq}
                    transform={"rotate(" + x.angle + ")"}
                    d={"M0 0 V-" + (x.runs >= 4 ? 100 : 20 + x.runs * 18)}
                    stroke={x.runs >= 4 ? "#ffd465" : "white"}
                  >
                    <title>
                      #{x.seq} · {x.runs} runs
                    </title>
                  </path>
                ))}
            </g>
          </svg>
          <input
            aria-label="Rotate field"
            type="range"
            max={360}
            value={angle}
            onChange={(e) => turn(+e.target.value)}
          />
        </section>
      </div>
    </div>
  );
}
