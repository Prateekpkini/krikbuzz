# Krikbuzz Live

Follow a simulated India–Australia T20, rewind a wicket without losing live updates, ask for the evidence behind a momentum shift and predict the next over with other fans. Scores, replay and the analyst all use the same sequenced deliveries.

**[Open Krikbuzz Live](https://krikbuzz-vert.vercel.app)** · Vercel with Neon PostgreSQL on the free database plan. The public app passed HTTP, browser and reconnect checks. The simulation can pause when functions are idle. A separate always-on worker is still required for uninterrupted operation.

![Krikbuzz Live desktop match centre](docs/1440.jpg)

[360 px](docs/360.jpg) · [390 px](docs/390.jpg) · [768 px](docs/768.jpg) · [1024 px](docs/1024.jpg) · [1440 px](docs/1440.jpg)

## Run locally

Use Node 22.19+ on the 22.x line and npm. From a clean checkout run the following.

```sh
npm ci
npm run build
npm start
```

Open [localhost](http://localhost:3000). No external account is required to watch. Create a fan account to chat, ask questions and predict. The server starts the simulator even when no browser is open. The embedded PGlite database persists in .data. Only one process can open that directory. Set DATABASE_URL to use a PostgreSQL server for concurrent replicas. If using a local .env copied from .env.example, start with `node --env-file=.env --import tsx server/main.ts`. npm start reads exported variables.

[Deployment, secrets and recovery](docs/operations.md) · [Walkthrough and engineering questions](docs/demo.md) · [Roadmap](PLAN.md) · [GitHub Actions](https://github.com/Prateekpkini/krikbuzz/actions)

## Architecture

```mermaid
flowchart LR
    Browser[React and service worker] <-->|HTTPS and WebSocket| A[Node A]
    Fans[Other clients] <-->|HTTPS and WebSocket| B[Node B]
    A <-->|lock and commit| PG[(PostgreSQL)]
    B <-->|replay and commit| PG
    A <--> R[Redis pub/sub]
    B <--> R
    A --> AI[Constrained selection and moderation]
    AI --> Model[Optional Groq]
    A --> Push[Optional Web Push]
```

Express serves Vite output, JSON and the native WebSocket upgrade on one port. The application supports the demo match only. The server rejects other room IDs. The simulator generates a delivery about every 2.45 seconds. PostgreSQL row locking serializes the tick against every prediction. The same commit stores the new snapshot, delivery and any settled points. Sequence numbers never reset at the innings or cycle boundary. The data model lives in [schema.sql](server/schema.sql).

| Relation | Purpose |
| --- | --- |
| matches, balls | Current state and tick time, immutable event JSON per match and sequence, separate commentary and status |
| fans, sessions | Unique email, bcrypt cost 12, server-assigned role, SHA-256 digest of a random 256-bit token and seven-day expiry |
| predictions | Unique fan, match, cycle, innings and over with nullable awarded points |
| chat, limits | Match-local history and row-locked rolling windows |
| subscriptions | One browser endpoint per row with subscription keys and owner |

### Replay and delivery

After commit Redis signals other processes. A serialized drain reads ordered SQL batches after each server's cursor. A 450 ms poll repairs missed wakeups. The server registers a new socket before fetching replay through its current cursor. Later balls enter a per-socket queue during replay. It drains that queue synchronously and suppresses older sequences. Each browser retries with exponential backoff capped at 15 seconds. Heartbeats, bounded replay batches, a send buffer limit and slow-client disconnection bound server work. Replay starts at the last accepted sequence on reconnect.

Time Machine controls the viewed index independently of ingestion. Use the slider, jump to a boundary or wicket, play an over or return live. The browser keeps the current and preceding cycles received in this session for offline use. Older cycles remain queryable through HTTP. The field is a lazy-loaded 2D wagon wheel with random directions stored per event. The batting-side win estimate applies a logistic curve to the margin above 1.4 runs per ball, subtracting four runs per wicket above a pace of one per 24 balls, with scale 18. In a chase the margin uses projected runs minus the first innings total. This heuristic has no predictive validation.

### Analyst and moderation

The server classifies supported questions and calculates facts from one innings. Try “Compare Sharma and Gill”, “Momentum” or “First innings summary”. The summary selects score, leading scorer and most productive over. References use #seq. The provider may choose between complete verified lines or their ordering. The server rejects any changed sentence, including an invented number. This limits conversational range. No model-generated SQL or tools are used. User questions stay on the server. Chat moderation sends message text to the provider if configured.

Each ball gets asynchronous commentary after commit. A pending-row sweep handles interruption. Groq calls have a 1.6 second timeout, at most two attempts and a shared 45-request budget per process per minute. Answers cache by final sequence and selected facts. Missing keys use deterministic commentary and responses. Chat normalizes text, blocks known abuse and accepts a limited phrase list and selected reactions without credentials. Try “Great shot!” or “Go Australia!”. Configured provider failure blocks the message. No real provider calls were verified.

## HTTP and WebSocket contract

Use JSON and `Authorization: Bearer <token>` for protected routes. Replace `:id` with `demo`. All over and innings numbers start at one. Validation returns 400, authentication 401, authorization 403, conflicts 409, blocked chat 422 and throttling 429.

| Method and route | Input and response |
| --- | --- |
| GET /api/health | {"status":"ok"} |
| POST /api/auth/signup, /api/auth/login | email, password, name on signup only → token and user. Passwords require eight characters and at most 72 UTF-8 bytes |
| POST /api/auth/logout | Revoke the current token |
| GET /api/matches | matches array with id, seq and snapshot |
| GET /api/matches/:id/balls?since=0 | balls in ascending order strictly after since. Optional cycle filter |
| WS /ws?matchId=demo&since=0 | Ball messages have type ball, seq, at, innings, over, ball, outcome, runs and snapshot s. Other types include comment, prediction, leaderboard and chat |
| POST /api/matches/:id/predictions | Fan sends innings, over, bucket and optional cycle. Valid buckets are 0-5, 6-10 and 11+ |
| GET /api/matches/:id/predictions | Community counts and up to 100 personal picks with a token |
| GET /api/matches/:id/leaderboard | Top 100 by points across cycles |
| GET or POST /api/matches/:id/chat | Latest 60 messages or authenticated text of 1–280 characters. Five attempts per ten seconds, including blocked attempts |
| POST /api/matches/:id/ask | Authenticated question → answer |
| POST /api/matches/:id/simulate | Admin adds one immediate ball |
| GET /api/diagnostics | Admin-only runtime metrics |
| GET or POST /api/push | Public VAPID key or authenticated subscription and removal |

The first event locks an over, including a wide. Six legal balls complete it. The over total includes extras. A correct bucket earns 10 points, an adjacent one 3 and the other 0. The final partial over settles on actual runs. Unstarted overs at innings end are voided. A null-only update prevents duplicate settlement. The public standings are cumulative.

## Verification

Run the following in a separate terminal with the server running. Use Chrome locally. CI installs Chromium. For an isolated test deployment set BASE to its origin. The tests create accounts, messages and predictions. The load harness estimates server time from /api/time and the lowest round-trip sample.

```sh
npm test
node tests/admin.mjs
node tests/contracts.mjs
node tests/load.mjs
node tests/journey.mjs
node tests/pwa.mjs
node tests/visual.mjs
```

Use CLIENTS=150 to repeat the stress run. For two servers sharing PostgreSQL and Redis, set SECOND to the second origin and run `node tests/replicas.mjs` and the load test. [The two-server workflow](https://github.com/Prateekpkini/krikbuzz/actions/runs/52119096304) passed with PostgreSQL 17 and Redis 7, including chat publication and shared rate limiting.

| Local run | Live samples | p50 | p95 | p99 | Max | Missed / duplicate / unordered |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 50 clients, embedded, updated backend | 350 | 8 ms | 13 ms | 15 ms | 16 ms | 0 / 0 / 0 |
| 150 clients, embedded, earlier build | 1,050 | 7 ms | 18 ms | 19 ms | 20 ms | 0 / 0 / 0 |
| 50 split across two servers, PostgreSQL with Redis disabled | 350 | 25 ms | 409 ms | 409 ms | 410 ms | 0 / 0 / 0 |

Each run disconnects all clients for 5.3 seconds. Latencies measure generation timestamp through receipt for live messages. Replay is excluded from latency but included in sequence reconciliation against SQL. These short loopback tests do not measure production latency. A separate local two-process PostgreSQL restart resumed at a higher sequence.

Nine automated scoring and reliability tests passed. The HTTP contract script and standalone admin checks passed. Browser journeys passed at 390 and 1440 px with signup, login, replay, predictions, chat, analyst, analytics, offline reload and reconnection. Five screenshot widths passed horizontal overflow checks. Local Lighthouse measured 84 performance and 100 accessibility with LCP 3.2 s. The dependency audit reported zero known advisories after upgrading Lighthouse.

### Public deployment evidence

The initial disposable preview had divergent sequences on different instances. The production deployment uses a shared Neon database. When Redis is absent, PostgreSQL LISTEN and NOTIFY on a direct connection signal connected replicas. The ordered SQL drain repairs missed ball wakeups. The Redis path is tested in CI.

| Public test | Live samples | p50 | p95 | p99 | Max | Missed / duplicate / unordered |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 50 clients after attaching Neon | 520 | 166 ms | 263 ms | 478 ms | 581 ms | 0 / 0 / 0 |
| 50 clients after PWA update | 533 | 138 ms | 310 ms | 503 ms | 597 ms | 0 / 0 / 0 |

The final test used an estimated server offset of +1,985 ms at start and +1,978 ms at end. Minimum round trips were 236 and 218 ms respectively. Asymmetric network delays introduce uncertainty. Samples cover live messages after each socket opened. The sequence audit includes replay. These measurements describe the test windows only.

Public HTTP contracts and Playwright journeys at 390 and 1440 px passed. Screenshots above were taken on the public origin. Lighthouse measured 98 performance, 100 accessibility and 1.8 s LCP on a hosted run before the last icon update. Chrome returned no installability errors. Synthetic speech input filled the question field, and two test push events for one wicket produced one notification.

### Release gaps

The hosted simulator missed the three-second cadence when there was no sustained traffic. One observed interval was 23.441 s. Free-tier usage caps, managed restores, the Docker build, a live Groq integration, physical microphone capture, installation on a device and end-to-end push delivery remain unverified. The subscription lifecycle test uses synthetic data. No 3D renderer is shipped. The browser shows a short rolling replay window. Predictions, chat and analytics are specific to the demo. Production was deployed by CLI because automatic GitHub connection did not complete. See the operations guide for limits and scaling work. No competition point total is asserted.
