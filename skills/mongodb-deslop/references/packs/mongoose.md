# Mongoose

Compare schema options with the actual catalog. A unique declaration requires an installed index. Inspect autoIndex and deployment-time syncIndexes before proposing changes. syncIndexes drops indexes the schema does not declare. Compare save, updateOne, findOneAndUpdate, bulkWrite and native collection paths for hooks, defaults, casting and validation. Update validators are off by default, and with runValidators they still cover only changed paths and skip $inc. aggregate does not cast ids in $match.

Test a stale save and a direct update against the same version. Check optimisticConcurrency, versionKey and which writes advance it. Verify explicit sessions or the configured [transaction context](https://mongoosejs.com/docs/transactions.html) through nested helpers. Compare lean and hydrated reads when getters or virtuals carry meaning. Count populate commands with varying parent counts and per-document limits.
