# Development log and acceptance backlog

Baseline 598ce88 has only a README. The supplied brief is the contract. No separate judging fixture, deployment target or provider credentials were supplied.

1. Foundation — strict TS, one HTTP origin, Node 22, React/Vite, CI. Use PostgreSQL tables for users, match snapshot, immutable deliveries, predictions and chat. Embedded Postgres for local runs. Validate clean builds.
2. M1/M2 — bcrypt, bearer sessions and server roles. Test escalation, invalid requests, legal counts, extras, chase, restart and increasing IDs across cycles.
3. M3 — lock the match row for each tick. Redis wakes replicas, SQL repairs missing wakeups. Serialize catch-up per socket. Compare 50+ clients with persisted sequences across reconnect, measure latency and detect gaps.
4. M4/M5 — share tick lock with submissions, unique bets-free predictions, null-only settlement. Race duplicate/late entries and chat windows, test abuse and upstream failure.
5. M6 — constrain model choices to verified sentences. Exercise unsupported questions, injection and timeouts. Keep commentary off the write path.
6. M7 — dark pitch green, lime highlights, bold tabular scores and team colours. Prioritize score, current over and timeline. Test replay while live, auth, chat, predictions and analytics across five viewport sizes.
7. Bonus — offline snapshot and reconnect, optional voice and push, two replicas and diagnostics. Verify permissions, stale states and fallback.
8. Release — repeat contracts against deployment, record measured results, operating limits and walkthrough. External hosting, model access and push credentials are release dependencies.
