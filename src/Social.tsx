import { useState, useEffect, useRef } from "react";
import {
  Mic,
  Send,
  Sparkles,
  MessagesSquare,
  Trophy,
  Target,
  X,
} from "lucide-react";
import { api, type User } from "./feed";
import { buckets, type Ball } from "./cricket";
export function Login({
  save,
  close,
}: {
  save: (u: User) => void;
  close: () => void;
}) {
  const [signup, toggle] = useState(false),
    [err, error] = useState(""),
    [busy, set] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          set(true);
          try {
            save(
              await api(
                "/auth/" + (signup ? "signup" : "login"),
                Object.fromEntries(new FormData(e.currentTarget)),
              ),
            );
            close();
          } catch (e: any) {
            error(e.message);
          } finally {
            set(false);
          }
        }}
      >
        <div className="row">
          <h2>{signup ? "Create account" : "Sign in"}</h2>
          <button type="button" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {signup && (
          <input
            required
            name="name"
            aria-label="Name"
            maxLength={40}
            placeholder="Name"
          />
        )}
        <input
          name="email"
          type="email"
          required
          placeholder="Email"
          aria-label="Email"
        />
        <input
          required
          name="password"
          minLength={8}
          type="password"
          placeholder="Password (8+ characters)"
          aria-label="Password"
        />
        <small role="alert">{err}</small>
        <button className="primary" disabled={busy}>
          {busy ? "Please wait" : signup ? "Sign up" : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => {
            toggle(!signup);
            error("");
          }}
        >
          {signup ? "Use existing account" : "Create account"}
        </button>
      </form>
    </dialog>
  );
}
type Props = { login: () => boolean; update: number };
export function Panel({
  login,
  update,
  chat = false,
}: Props & { chat?: boolean }) {
  const [text, set] = useState(""),
    [answer, show] = useState(""),
    [busy, wait] = useState(false),
    [messages, list] = useState<any[]>([]);
  useEffect(() => {
    if (chat)
      api("chat")
        .then((x) => list(x.messages))
        .catch(() => show("Waiting for connection"));
  }, [chat, update]);
  const Speech =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  function listen() {
    const mic = new Speech();
    mic.lang = "en-IN";
    mic.onresult = (e: any) => set(e.results[0][0].transcript);
    mic.onerror = () => show("Voice unavailable. Type your question instead.");
    mic.onend = () => wait(false);
    mic.start();
    wait(true);
  }
  async function submit(value: string) {
    if (!value.trim() || !login()) return;
    wait(true);
    try {
      const result = await api(
        chat ? "chat" : "ask",
        chat ? { text: value } : { question: value },
      );
      show(result.answer || "");
      set("");
    } catch (e: any) {
      show(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className={chat ? "" : "ai"}>
      <h2>
        {chat ? (
          <>
            <MessagesSquare />
            Fan zone
          </>
        ) : (
          <>
            <Sparkles /> Ask the match <label>AI</label>
          </>
        )}
      </h2>
      {chat ? (
        <div className="scroll">
          {messages.length === 0 && <p>Start the conversation</p>}
          {messages
            .slice()
            .reverse()
            .map((m) => (
              <p key={m.id}>
                <b>{m.name}</b>　{m.text}
              </p>
            ))}
        </div>
      ) : (
        <p>Get insights grounded in live match data.</p>
      )}
      <div className="row wrap chips">
        {(chat
          ? ["Great shot!", "Go India!", "Go Australia!"]
          : ["Who's scoring most?", "Momentum", "Key wickets"]
        ).map((t) => (
          <button key={t} disabled={busy} onClick={() => submit(t)}>
            {t}
          </button>
        ))}
      </div>
      <form
        className="compose row"
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
      >
        <input
          placeholder={chat ? "Message fans" : "Ask a question…"}
          aria-label={chat ? "Message fans" : "Ask a question"}
          maxLength={chat ? 280 : 250}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        {!chat && Speech && (
          <button
            type="button"
            disabled={busy}
            onClick={listen}
            aria-label="Voice input"
          >
            <Mic />
          </button>
        )}
        <button className="primary" aria-label="Send" disabled={busy}>
          <Send />
        </button>
      </form>
      <div aria-live="polite">{busy ? "Please wait…" : answer}</div>
    </section>
  );
}
export function Arena({ b, update, login }: { b: Ball } & Props) {
  const [data, set] = useState<any>({ counts: [], history: [] }),
    [board, list] = useState<any[]>([]),
    [msg, say] = useState("");
  const innings = b.s.ended || b.over === 20 ? 2 : b.innings;
  const over = innings !== b.innings ? 1 : b.over + 1;
  useEffect(() => say(""), [over, innings, b.cycle]);
  useEffect(() => {
    api("predictions")
      .then(set)
      .catch(() => say("Waiting for connection"));
    api("leaderboard")
      .then((x) => list(x.leaderboard))
      .catch(() => {});
  }, [update, b.over, b.cycle, b.innings]);
  const match = (x: any) =>
    x.cycle === b.cycle && x.over === over && x.innings === innings;
  const picked = data.history.find(match),
    counts = data.counts.filter(match),
    sum = counts.reduce((n: number, x: any) => n + x.n, 0);
  const resolved = data.history.filter((x: any) => x.points != null);
  return (
    <div className="grid">
      <section>
        <h2>
          <Target />
          Prediction arena
        </h2>
        <p>
          {over > 20 || b.s.result
            ? "Locked until the next match"
            : "Innings " +
              innings +
              " · Over " +
              over +
              " · " +
              (picked ? "Prediction locked" : "Open until the first ball")}
        </p>
        <div className="row picks">
          {buckets.map((bucket) => (
            <button
              key={bucket}
              className={picked?.bucket === bucket ? "selected" : ""}
              disabled={!!picked || over > 20 || !!b.s.result}
              onClick={async () => {
                if (login())
                  try {
                    await api("predictions", {
                      bucket,
                      innings,
                      over,
                      cycle: b.cycle,
                    });
                    set(await api("predictions"));
                  } catch (e: any) {
                    say(e.message);
                  }
              }}
            >
              {bucket} runs{" "}
              <small>
                {Math.round(
                  (100 *
                    (counts.find((x: any) => x.bucket === bucket)?.n || 0)) /
                    (sum || 1),
                )}
                %
              </small>
            </button>
          ))}
        </div>
        <p>{msg}</p>
        <small>
          10 points for a hit · 3 for an adjacent range · {sum} votes
        </small>
        <h3>
          My picks ·{" "}
          {resolved.findIndex((x: any) => x.points !== 10) < 0
            ? resolved.length
            : resolved.findIndex((x: any) => x.points !== 10)}{" "}
          straight hits
        </h3>
        {data.history.map((x: any, i: number) => (
          <p className="row" key={i}>
            Match {x.cycle} · I{x.innings} · Over {x.over} · {x.bucket}{" "}
            <em key={x.points}>
              {x.points == null ? "Pending" : "+" + x.points}
            </em>
          </p>
        ))}
      </section>
      <section>
        <h2>
          <Trophy />
          Leaderboard
        </h2>
        {!board.length && (
          <p>Scores appear after the first prediction settles.</p>
        )}
        {board.map((x, i) => (
          <p key={x.id} className="row">
            {i + 1}. {x.name}
            <b>{x.points} pts</b>
          </p>
        ))}
      </section>
    </div>
  );
}
