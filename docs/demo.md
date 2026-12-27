# Five-minute walkthrough

| Time | Demonstration |
| --- | --- |
| 0–45 s | Open two browser widths. Point to the simulated fixture, current batters and connection sequence. Watch legal overs and extras update. |
| 45–90 s | Submit a next-over pick. Compare the community split, lock and previous points. Return after the over settles. |
| 90–145 s | Select a boundary in commentary. Play its over while the header sequence advances. Return live. Toggle cumulative runs and run rate, rotate the simulated field. |
| 145–205 s | Ask for momentum and the first innings summary. Trace a sequence back to the score. Try a fabricated score question. Identify whether the provider is configured or in fallback. |
| 205–245 s | Send Great shot! in Fan Zone. Show the other client receiving it. Show the leaderboard and personal history. |
| 245–285 s | Reload offline, then reconnect. Show the replay counter under Ops with an authorized account. Present the measured live latency table separately. |
| 285–300 s | Explain deployment status and current limits. Demonstrate voice or push only on a verified device. |

## Judge questions

1. **What catches up a disconnected fan?** The last applied sequence is sent on reconnect. A socket queues new events while replay reads through a captured high-water mark. The queue is drained synchronously before normal delivery.
2. **What prevents invented statistics?** Server arithmetic creates complete candidate sentences. The model may select an exact candidate only. Anything else uses a deterministic candidate. Unsupported intents receive a refusal.
3. **What fails at 100,000 fans?** Likely outbound capacity and bursts of per-fan REST and replay work. No test at that scale has been run.
4. **How is double scoring prevented?** The prediction key includes fan, cycle, innings and over. The same match lock orders submissions and deliveries. Settlement updates only null points in the delivery transaction.
5. **How do replicas coordinate?** Redis carries wakeups and fan events. Every process reads committed sequences from PostgreSQL, with periodic repair for missed wakeups.
6. **How does restart work?** Snapshot and delivery commit together. The next process resumes the snapshot, with pending commentary repair outside the scoring path.
7. **Why one application?** One origin simplifies authenticated HTTP, WebSockets and offline caching. Shared TypeScript keeps the replay and live calculations consistent.
8. **What keeps simulation running?** Each always-on process checks the locked tick timestamp every 350 ms. Only the first eligible writer advances the match. All sleeping or stopped replicas mean no deliveries.
