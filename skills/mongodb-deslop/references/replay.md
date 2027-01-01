# Regression probes

Use a barrier or deterministic stubs instead of sleeps. Repeat with the control in each pair. Record the earliest violated invariant.

| Probe | Fault to inject | Control and expected result |
| --- | --- | --- |
| Independent exclusions | Both writers read an empty array, then replace it with different singleton arrays | Two atomic set additions preserve both distinct dates. Replaying one does not duplicate it. |
| Release a group | Two eligible children and a bystander, default single update | Scoped multi-update changes both children. Interrupt after one and verify replay completes. |
| Restart cleanup | Clear the pending bit, then fail the purge | Leave the bit until purge succeeds. Run the real worker again and check it still selects the row. |
| Retire a parent | Pause a producer after reading the parent, resume after final deletion | Verify a generation check or reconciliation removes any orphan. Repeat after losing the delete acknowledgement. |
| Concurrent replacement | Freeze time at the stored timestamp, have two writers condition on it and write the same timestamp | A monotonically advanced revision admits one writer. Verify the loser reloads or reports conflict. |
| Live archive | Give three records the same sort date, page size two and another subscription publishing older records | Both pages contain all three IDs exactly once on a static dataset. The local view excludes unrelated records. |
| Expiring fixtures | Write a record dated years before the database clock under a fake app clock | Check the actual expiry index and use a nonexpired fixture for unrelated tests. Do not depend on the cleanup interval. |
| Stale membership | Enumerate a group, move a child elsewhere, then finish the original deletion or transfer | Include original membership in the write predicate. The moved child survives at its new destination and is excluded from follow-up work. |
| Overlapping transitions | Hold the first operation before it parks children, finish reactivation, then release the first operation | The final parent state agrees with child placement. Repeat after interrupting a parent change and retry the public operation. |
| Complementary views | Seed false, null, missing and timestamp values, then compare the open and history queries before and after client filtering | Use the product's truth table. Check server results independently even when rendering hides extra documents. |
| Replay identity | Submit changed input under the same operation ID, then replay the original after editing and deleting the resource | Define whether the ID identifies a request or an entity. Match immutable input when required. Preserve later edits and test the receipt horizon. |
