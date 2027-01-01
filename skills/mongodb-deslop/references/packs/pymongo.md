# PyMongo

Trace client lifetime across process forks and async event loops. Inspect codec_options, UUID representation, timezone awareness and Decimal128 conversion. Round-trip an aware timestamp at millisecond precision. Test a legacy UUID if representation has changed.

Pass session explicitly through [transaction operations](https://www.mongodb.com/docs/languages/python/pymongo-driver/current/crud/transactions/). A retried callback can execute twice. Check matched_count versus modified_count and acknowledged write settings. Inspect list(cursor), unbounded to_list and repeated cursor indexing. Verify cursor cleanup on early return and cancellation. Compare command counts on small and large batches.
