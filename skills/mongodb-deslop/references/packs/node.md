# Node.js driver

Follow every MongoClient constructor and close path. Check worker count, topology and [pool settings](https://www.mongodb.com/docs/drivers/node/current/connect/connection-options/connection-pools/). Compare waitQueueTimeoutMS, server selection and the operation deadline. timeoutMS has no effect from driver 7.8 and 6.22, so look for maxTimeMS or socketTimeoutMS. Test a saturated pool before attributing delay to execution.

Trace session through helper options, including raw writes. Do not parallelize a transaction on one session. Check the pinned findOneAndUpdate return shape and returnDocument choice before using the claimed value. Test an unmatched guard and a matched no-op separately.

Round-trip Long, Decimal128, ObjectId and Date through BSON and JSON. Check promoteLongs, useBigInt64 and ignoreUndefined at client, database, collection and operation scope. Log command counts and duration without query payloads.
