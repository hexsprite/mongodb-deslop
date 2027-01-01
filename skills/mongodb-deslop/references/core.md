# Core rules

## Model the data that changes together

- **D1 Bound growth.** Embed children read and changed with their parent when size and contention are bounded. Estimate peak count × encoded size plus overhead against the 16 MiB document limit. For growing histories compare bucketed or separately indexed children. A missing cap alone proves no outage.
- **D2 Give copies a meaning.** Distinguish immutable snapshots from live mirrors. For a mirror identify the authoritative writer, tolerated lag and rebuild process. Test edits and parent deletion with a delayed worker.
- **D3 Specify BSON states.** Make a truth table for absent, null, false, date and legacy types on each read and migration. Equality to null also matches missing fields. Check defaults on raw writes and whether server validation actually enforces the application schema.
- **D4 Enforce identity.** Match business scope, normalization and collation to a unique index. Check existing duplicates, partial filter membership, optional fields and shard-key restrictions. A unique multikey index alone cannot deduplicate elements within one document. For multiple conditions on one array element check whether $elemMatch is required.
- **D5 Trace ownership.** Follow authenticated scope through reads, writes, joins and background work. Account for legitimate shared records and trusted internal jobs. Check projected fields against consumer needs and test isolation with synthetic owners.

## Writes and recovery

- **W1 Preserve independent changes.** Interleave two readers before either write. Prefer dotted changes, $inc, $pull or $addToSet for independent deltas. Verify set semantics, BSON equality and order requirements. For enumerate-then-write loops, include mutable membership in the final predicate and do follow-up work only for successful matches. For replacement, match a revision advanced by every competing writer and handle zero matches. A timestamp can repeat. Test equal clock ticks.
- **W2 Count affected documents.** Compare zero, one and two matches against the caller's contract. Distinguish matched from modified, especially on no-op replay. A multi-update or bulk command can leave a committed prefix. Check ordered failure and partial results.
- **W3 Make retries converge.** Race two creates and replay after a lost acknowledgement. Back an upsert with a suitable unique key. Only treat a duplicate on the intended identity as success after validating the saved result. Distinguish conflicting payloads from identical retries.
- **W4 Preserve a recovery path.** Stop after every durable step. Identify the automatic retry, its selector and what still makes the work discoverable. Clear pending markers only after required work. Check late child inserts after a sweep and stale workers after a lease changes. Replay the public entry point. An idempotent helper cannot repair a row that moved outside its caller’s selector. A second sweep alone leaves a window. Require a fence or demonstrated repair.
- **W5 Choose the atomic boundary.** Prefer one document when possible. If intermediate states violate requirements and cannot be repaired within the contract, check transaction support and session propagation on every operation. Avoid concurrent operations on one transaction session. A retried callback can repeat external effects. Use durable intent and idempotent delivery for external work.

## Reads and indexes

- **Q1 Match the workload.** Record filter, sort, projection, limit, collation and cardinality. Start with equality keys then sort and range, comparing a selective range first when warranted. Check partial predicates, multikey bounds and each $or branch. Index-supported sort does not imply a covered query.
- **Q2 Page consistently.** Use a unique tie-breaker. For descending (at, _id), seek at < t OR (at = t AND _id < id), preserving scope and BSON types. Test ties across a boundary and define behavior if sort keys move. A stable tie-breaker does not freeze a live dataset.
- **Q3 Measure cost.** On an authorized representative fixture compare explain("executionStats") for common and skewed inputs. Record returned rows, keys and documents examined, blocking sorts, fetches and spills. Check repeated queries per request. A scan on a tiny collection can be appropriate. Verify actual indexes and other consumers before suggesting removal.

## Rollout

- **M1 Plan coexistence.** Trace empty, supported old and current databases through startup. Check readers during mixed deployments, dual writes if needed, phased validation and rollback before removing old fields. Distinguish a fresh-install baseline from an upgrade.
- **M2 Restart a backfill.** Bound batches with a stable key, guard against newer writes, checkpoint after durable success, retry a partially applied batch and reconcile late rows. Test interrupted index creation and duplicate preflight before enabling uniqueness.
- **M3 Separate expiry from deletion.** TTL cleanup is asynchronous. Check logical expiry at read time when required. Test missing and invalid dates and compare application fake time with the database clock before diagnosing disappearing fixtures.

Check version-specific details in MongoDB's [atomicity](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/), [transactions](https://www.mongodb.com/docs/manual/core/transactions/), [unique indexes](https://www.mongodb.com/docs/manual/core/index-unique/), [ESR](https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/) and [TTL](https://www.mongodb.com/docs/manual/core/index-ttl/) guides.

## Driver and lifecycle checks

- **D6 Preserve exact values.** Round-trip a 64-bit integer above the safe JS range, a precise monetary value and a typed cursor through the actual driver, serialization and client. Preserve BSON types or use an explicitly reversible boundary. Check rounding policy at the point of arithmetic.
- **D7 Reject incomplete scope.** Exercise an omitted identifier, explicit null and an empty list through filter construction, including driver serialization. Distinguish an intentional global query from a missing required predicate. Validate allowed fields and operators before building a selector.
- **D8 Trace retirement.** Decide whether a retired record still reserves its identity. Check partial unique filters against every writer and reader, restore conflicts, joins, cascades and retention requirements. A historical snapshot can legitimately outlive its parent.
- **W6 Fence workers.** Claim eligible work with one conditional findOneAndUpdate, return the new claim token and check it on extension, completion and failure. Simulate worker A resuming after B reclaimed a job. External effects also need stable deduplication or a downstream fence.
- **W7 Serialize capacity.** Race two callers at N−1. Separate inserts after a count can both commit even with snapshot reads. Force contention on a shared guard document with a conditional increment or decrement, and commit any dependent records in the same transaction. Test releases and replay.
- **W8 Distinguish uncertain commits.** Trace the installed driver's retry behavior. An unknown commit outcome calls for commit resolution, while a transient transaction failure can require a fresh transaction. Bound retries, preserve operation identity and check replay after an unrelated write. A last-operation field alone cannot protect arbitrary delayed retries.
- **Q4 Count fan-out.** Vary parent count and child density. Count commands including getMore, contrast sequential reads, parallel reads and bounded batches. Check $lookup indexes and multiplication from unwinding independent arrays. Preserve ordering, duplicates, hooks and memory bounds when batching.
- **Q5 Budget connections.** Inventory clients per process, topology, replica counts and concurrency. Observe checkout delays under load. Set finite wait, selection and operation budgets against request deadlines. Distinguish pool starvation from slow execution. Release sessions and close short-lived clients on all paths.
- **M4 Check environment parity.** Compare server, FCV, topology, read/write concerns, roles, collation, validation mode and actual index definitions in development, CI and the target. Record unknowns. Repeat transaction tests on a replica set. Separate catalog drift from deliberate rollout overlap.
