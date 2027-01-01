# Review and design workflows

## Diff review

Resolve the supplied base and head to commits. For a branch use `git diff --name-status BASE...HEAD` and inspect the patch, renames and callers. Include separately requested staged or working changes. If the base is unknown, state the comparison you can establish. Compare behavior on both revisions using the same input. Label each item introduced, newly exposed by a caller, pre-existing, or undetermined. Keep inherited issues separate from merge blockers.

Check pending migrations, startup index creation and scheduled scripts together. Record how applied status was established. Follow each intermediate deployment state for compatibility and judge persistent drift after the entire sequence. An old migration alone cannot establish current drift.

## Design

Deliver a concrete schema, BSON example, indexes, access patterns, migration or startup change, and tests in the requested stack. State owner, optional-field semantics, consistency boundary, maximum growth, deletion behavior and read/write concerns. Compare alternatives only where the tradeoff matters. For each claimed invariant provide an accepted input and a rejected input or conflicting schedule. Add an upgrade case from a legacy row, a retry and a rollback plan.

Example for reusing a retired handle within an account, using Node collection options and an index:

```js
const validator = { $jsonSchema: {
  bsonType: 'object', required: ['account','handle','live'],
  properties: { account: {bsonType:'string'}, handle: {bsonType:'string'}, live: {bsonType:'bool'} }
}}
await db.createCollection('handles', {validator})
await db.collection('handles').createIndex({account:1,handle:1},
  {name:'active_handle',unique:true,partialFilterExpression:{live:true}})
```

Accept two different accounts or one retired copy. Reject a second live copy in the same account, including a restore. For an existing collection deploy compatible writers first, backfill missing flags with guarded updates, resolve active duplicates, then build the index and enable strict validation. Keep readers compatible through rollback. A rollback to writers omitting live must first restore compatible validation and identity enforcement.

## Report and coverage ledger

Start with the highest-impact demonstrated consequence. Include evidence tier, scope and smallest safe change. Distinguish an expensive-looking selector from observed cost. Combine repeated causes and explicitly say if no defect was demonstrated.

| Surface | Scope and revision | Evidence | Verdict or remaining work |
| --- | --- | --- | --- |
| Stack | Server, FCV, topology, driver, wrappers, runtime | Manifest, startup, authorized catalog | List unresolved version or parity gaps |
| Changes | Diff, migration order, backfills, jobs | Base vs head and rollout state | New, inherited, unknown |
| Reviewed | Collection, paths and rule IDs | Source lines, commands, observed outputs | Reproduced, source-proven, mechanism only, needs evidence |
| Cleared | Suspect path and control | Counterexample, enforcing test or index | Explain why it cannot fail here |
| Search only | Pattern and directories | Count with exclusions | No correctness conclusion |
| Omitted | Unsampled paths and unavailable infrastructure | Missing signal | Next discriminating test |

## Optional catalog comparison

With the repository tooling installed, run `npm run catalog -- expected.json observed.json` from the package root. For explicitly authorized metadata access only, supply DESLOP_READ_URI through the environment with a read-only identity and run `npm run catalog -- expected.json --live DB`. Never collect credentials in the report. Standalone skill users can compare equivalent authorized listCollections and listIndexes results manually.

Both files are collection maps in Extended JSON, for example:

```json
{"handles":{"validator":{},"indexes":[{"name":"active_handle","key":{"account":1,"handle":1},"unique":true,"partialFilterExpression":{"live":true}}]}}
```

Compare complete ordinary collection inventories. Validation defaults are strict and error. Include full index options and preserve compound key order. Server-generated index version, namespace, background and the default _id index are ignored. Report differences by name. Review expanded collations, aliases, special indexes and equivalent predicates manually. Exclude views, system and time-series metadata, Atlas Search indexes and encrypted configuration from conclusions. No changes are applied. Exit 0 means equal, 1 differences and 2 execution error.
