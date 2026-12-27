import { createRoot } from "react-dom/client";
import { lazy, Suspense, useState, useEffect } from "react";
import {
  Sun,
  Moon,
  Radio,
  ChartSpline,
  Target,
  MessagesSquare,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Hero, Card, Momentum, Timeline, Replay } from "./Match";
import { Arena, Login, Panel } from "./Social";
import { Alerts } from "./Alerts";
import { stored, api, useFeed, type User } from "./feed";
import "@fontsource-variable/inter/index.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
const Analysis = lazy(() => import("./Analysis"));
function Diagnostics() {
  const [info, set] = useState({});
  useEffect(() => {
    const refresh = () =>
      api("/diagnostics")
        .then(set)
        .catch(() => set({ status: "Unavailable" }));
    void refresh();
    const id = setInterval(refresh, 3000);
    return () => clearInterval(id);
  }, []);
  return (
    <section>
      <h2>Operations</h2>
      {Object.entries(info).map(([key, x]) => (
        <p className="row" key={key}>
          {key}
          <b>{String(x)}</b>
        </p>
      ))}
    </section>
  );
}
function App() {
  const { balls, status, update, preview } = useFeed();
  const [user, set] = useState<User | null>(() => stored("account")),
    [modal, show] = useState(false),
    [light, theme] = useState(!!stored("light")),
    [page, tab] = useState(0),
    [seq, seek] = useState(0);
  const latest = balls.at(-1),
    b = balls.find((x) => x.seq === seq) || latest;
  const all = balls.filter((x) => x.cycle === b?.cycle && x.seq <= b.seq),
    bs = all.filter((x) => x.innings === b?.innings);
  const live = status === "Connected";
  function save(u: User | null) {
    if (!u) void api("/auth/logout", {}).catch(() => {});
    set(u);
    localStorage.setItem("account", JSON.stringify(u));
  }
  function login() {
    if (!user) show(true);
    return !!user;
  }
  const social = { update, login };
  return (
    <div className={light ? "app light" : "app"}>
      <header>
        <div className="shell row">
          <button
            className="brand"
            onClick={() => {
              tab(0);
              seek(0);
            }}
          >
            <img src="/icon.svg" alt="" />
            Krikbuzz<em>Live</em>
          </button>
          <nav>
            {["Match Centre", "Analytics", "Predictions", "Fan Zone"].map(
              (name, i) => {
                const Icon = [Radio, ChartSpline, Target, MessagesSquare][i];
                return (
                  <button
                    key={i}
                    aria-current={page === i ? "page" : undefined}
                    onClick={() => {
                      tab(i);
                      if (i >= 2) seek(0);
                    }}
                  >
                    <Icon />
                    {name}
                  </button>
                );
              },
            )}
          </nav>
          {user && <Alerts />}
          <button
            className="theme"
            aria-label="Toggle theme"
            onClick={() => {
              theme(!light);
              localStorage.setItem("light", JSON.stringify(!light));
            }}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          {user?.user.role === "admin" && (
            <button onClick={() => tab(4)}>Ops</button>
          )}
          <button
            className="primary"
            onClick={() => {
              if (user) {
                save(null);
                tab(0);
              } else show(true);
            }}
          >
            {user ? "Sign out" : "Sign in"}
          </button>
        </div>
      </header>
      <main className="shell">
        {preview && (
          <p role="status">
            Temporary preview · Scores and accounts can reset. Use test details
            only.
          </p>
        )}
        <div className="row title">
          <h1>India vs Australia</h1>
          <span>Simulated match</span>
          <small className={live ? "ok" : "warn"}>
            {live ? <Wifi /> : <WifiOff />}
            {status} {latest && " · #" + latest.seq}
          </small>
        </div>
        {!live && latest && (
          <p role="status">
            Showing saved scores. Updates will resume automatically.
          </p>
        )}
        {b ? (
          <>
            <Hero
              b={b}
              live={live}
              replay={!!seq}
              open={() => {
                if (page > 1) tab(0);
                seek(seq ? 0 : b.seq);
              }}
            />
            {seq !== 0 && (
              <Replay balls={balls} i={balls.indexOf(b)} go={seek} />
            )}
            {page === 0 ? (
              <div className="grid">
                <div>
                  <Card bs={bs} />
                  <Timeline
                    bs={bs}
                    go={(n) => {
                      seek(n);
                      window.scrollTo(0, 0);
                    }}
                  />
                </div>
                <div>
                  {!seq && <Panel key={user?.token} {...social} />}
                  <Momentum bs={bs} more={() => tab(1)} />
                </div>
              </div>
            ) : page === 1 ? (
              <Suspense fallback={<p>Loading insights…</p>}>
                <Analysis all={all} />
              </Suspense>
            ) : page === 2 ? (
              <Arena b={latest!} key={user?.token} {...social} />
            ) : page === 3 ? (
              <Panel chat key={user?.token} {...social} />
            ) : user?.user.role === "admin" ? (
              <Diagnostics />
            ) : null}
          </>
        ) : (
          <section className="loading">Waiting for the scoreboard…</section>
        )}
      </main>
      {modal && <Login save={save} close={() => show(false)} />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js");
