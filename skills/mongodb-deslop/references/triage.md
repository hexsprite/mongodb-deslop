# Find and clear

Use the first column as a search lead. Follow one concrete writer and its next reader. Clear a lead only when the last column is supported by evidence in this path.

| Rule | Find and failure example | Correction | Clear when |
| --- | --- | --- | --- |
| D1 | $push stores every reading forever | Cap a recent window or bucket full history | A hard product limit bounds total bytes |
| D2 | A copied display name stays stale after rename | Resolve live or rebuild on change | A receipt records the name at sale |
| D3 | $ne false admits unknown values to history | Select dates explicitly | A validated required boolean excludes other states |
| D4 | Duplicate optional handles hit a plain unique index | Scope uniqueness to eligible strings | Null is intentionally a single reserved slot |
| D5 | A loop deletes IDs after membership changes | Match current owner and group at write time | Ownership is immutable and independently enforced |
| D6 | Number(long) rounds a ledger ID | Preserve Long or canonical string | Every representable value is bounded safely |
| D7 | A missing owner becomes null or vanishes during serialization | Reject before building the selector | An authorized global report deliberately omits scope |
| D8 | A tombstone unexpectedly blocks reuse | Define live uniqueness and a restore policy | Historical identity must remain reserved |
| W1 | Two writers replace a stale array | Use atomic deltas or a checked revision | Exclusive whole-document replacement is intended |
| W2 | updateOne releases only one of several reservations | Scope updateMany and verify replay | A unique key guarantees at most one |
| W3 | Catching any duplicate acknowledges a different conflict | Match index and compare durable payload | The intended duplicate is verified |
| W4 | Clearing pending before cleanup makes a crash permanent | Preserve the retry selector until success | A scheduled reconciler demonstrably repairs it |
| W5 | One helper omits session and survives abort | Pass the same session through all operations | Independent audit logs deliberately survive rollback |
| W6 | Old worker completes by ID after lease expiry | Require the current claim token | Stale workers cannot commit or emit effects |
| W7 | count then insert overshoots the quota | Contend on a conditional counter | Capacity is explicitly advisory |
| W8 | Retrying an acknowledged-lost debit applies it twice | Resolve commit or replay by durable identity | A stable unique receipt covers the retry horizon |
| Q1 | Sort follows an incompatible index prefix | Match scope and ordering to a measured query | Small bounded input makes sorting harmless |
| Q2 | A date-only cursor drops ties | Seek on date and unique ID | Sort key is guaranteed unique |
| Q3 | A scan is called slow from source alone | Compare plans on representative values | A measured tiny scan meets its budget |
| Q4 | Parallel per-parent reads multiply commands | Batch IDs or group child results | A constant small fan-out preserves required hooks |
| Q5 | Per-request client creation exhausts sockets | Reuse a lifecycle-scoped pool with deadlines | A short-lived isolated process closes its client |
| M1 | A new required field rejects old writers | Expand, backfill, verify, then enforce | No old writer or legacy row can exist |
| M2 | Resume cursor advances before durable updates | Checkpoint after a guarded batch | Entire batch and checkpoint commit together |
| M3 | Expired records remain usable until TTL runs | Check logical expiry when reading | Only storage reclamation is required |
| M4 | Standalone CI misses transaction behavior | Exercise matching topology and catalog | A standalone test isolates a pure selector |
| T1 | Shared code uses a client-only synchronous method on the server | Split paths or await the supported API | Bundle boundaries prove it is client-only |
| T2 | A broad updateAsync silently changes one row | Check multi and actual wrapper behavior | The wrapper explicitly handles all matches |
| T3 | Resume races a paused child update across requests | Serialize the transition and test observer order | Intermediate rendering satisfies the contract |
| T4 | A local query shows rows from a sibling subscription | Apply the same scope locally | A deliberate merged view needs both sets |
| T5 | A 50-row window retains every waiting record | Measure and bound server retention | Upstream input is already bounded |
| T6 | A limited observer misses replacement rows after edits | Test active driver and fallback with live mutations | The effective driver passes the exact sequence |
| T7 | A registered migration is never targeted on startup | Verify imports and target version on upgrade | A separate deployment owner demonstrably runs it |
