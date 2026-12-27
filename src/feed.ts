import { useState, useEffect } from "react";
import type { Ball } from "./cricket.ts";
export type User = {
  token: string;
  user: { name: string; role: string; id: number };
};
export const stored = (key: string) =>
  JSON.parse(localStorage.getItem(key) || "null");
export async function api(path: string, body?: object) {
  const r = await fetch(
    "/api/" + (path.startsWith("/") ? path.slice(1) : "matches/demo/" + path),
    {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + stored("account")?.token,
      },
      body: JSON.stringify(body),
    },
  );
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Could not connect");
  return data;
}
export function useFeed() {
  const [balls, set] = useState<Ball[]>(() => stored("recent") || []);
  const [status, change] = useState("Connecting");
  const [preview, mark] = useState(false);
  const [update, bump] = useState(0);
  useEffect(() => {
    let stop = false,
      attempt = 0,
      socket: WebSocket,
      timer: number,
      last = balls.at(-1)?.seq || 0,
      seen = Date.now();
    const retry = () => {
      if (stop) return;
      change(navigator.onLine ? "Reconnecting" : "Offline");
      timer = window.setTimeout(connect, Math.min(15000, 500 * 2 ** attempt++));
    };
    async function connect() {
      try {
        const info = await api("/matches");
        if (stop) return;
        mark(!!info.preview);
        const m = info.matches[0];
        if (!last || info.preview || last > m.seq) {
          const data: Ball[] = (await api("balls?cycle=" + m.snapshot.cycle))
            .balls;
          if (stop) return;
          set(data);
          last = data.at(-1)?.seq || 0;
        }
        socket = new WebSocket(
          location.origin.replace(/^http/, "ws") +
            "/ws?matchId=demo&since=" +
            last,
        );
        socket.onclose = retry;
        socket.onopen = () => {
          seen = Date.now();
          attempt = 0;
          change("Connected");
          bump((x) => x + 1);
        };
        socket.onmessage = (e) => {
          const b = JSON.parse(e.data);
          if (b.type === "ball") {
            if (b.seq <= last) return;
            if (b.seq !== last + 1) return socket.close();
            seen = Date.now();
            last = b.seq;
            set((old) => [...old.filter((x) => x.cycle >= b.cycle - 1), b]);
          } else if (b.type === "comment")
            set((old) =>
              old.map((x) =>
                x.seq === b.seq
                  ? { ...x, comment: b.comment, status: b.status }
                  : x,
              ),
            );
          else bump((x) => x + 1);
        };
      } catch {
        retry();
      }
    }
    void connect();
    const check = setInterval(() => {
      if (Date.now() - seen > 9000) socket?.close();
    }, 3000);
    return () => {
      stop = true;
      socket?.close();
      clearInterval(check);
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (balls.length) localStorage.setItem("recent", JSON.stringify(balls));
  }, [balls]);
  return { balls, status, update, preview };
}
