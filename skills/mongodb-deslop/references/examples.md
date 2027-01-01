# Avoid and use

Common mistakes beside their fixes, in the Node.js driver. IDs match the [core rules](core.md).

## Model

### Keep growing history out of the parent (D1)

Every read loads the whole document, so an endless array slows unrelated queries long before the 16 MiB limit.

```js
// Avoid: the account grows with every event
await accounts.updateOne({ _id: accountId }, { $push: { events: event } })

// Use: one document per event, indexed for the page that lists them
await events.createIndex({ accountId: 1, at: -1, _id: -1 })
await events.insertOne({ ...event, accountId, at: new Date() })
```

- **Find:** `$push` without `$slice`, and arrays named events, logs, messages or history.
- **Clear:** A product limit keeps the array small, such as ten saved addresses.

### Leave absent fields out of a unique index (D4)

A sparse compound index still holds a document that has any one of its keys, so the second member without a handle is rejected.

```js
// Avoid: two members without a handle collide
await members.createIndex({ account: 1, handle: 1 }, { unique: true, sparse: true })

// Use: only real handles are unique, and a lookup by handle still uses the index
await members.createIndex({ account: 1, handle: 1 },
  { unique: true, partialFilterExpression: { handle: { $gt: '' } } })
```

- **Find:** `sparse: true` on a compound key, and partial filters on `$type`, which an ordinary lookup cannot use.
- **Clear:** The field is required, or null is meant to be taken once.

### Match conditions on one array element (D4)

Dotted conditions can be met by different elements, and a positional `$` then changes the wrong one.

```js
// Avoid: a has the sku, b has the stock, and b is decremented
await carts.updateOne({ _id, 'items.sku': 'a', 'items.left': { $gte: 5 } },
  { $inc: { 'items.$.left': -5 } })

// Use: one element has to meet both conditions
await carts.updateOne({ _id, items: { $elemMatch: { sku: 'a', left: { $gte: 5 } } } },
  { $inc: { 'items.$.left': -5 } })
```

- **Find:** Two dotted paths under the same array in one filter, above all beside `.$`.
- **Clear:** A single condition, or conditions that may match different elements on purpose.

### Take strings from a request, not objects (D7)

A JSON body can send `{"token":{"$ne":null}}`, which matches the first user with any token.

```js
// Avoid: the caller chooses the operator
await users.findOne({ resetToken: body.token })

// Use: only a string reaches the filter
if (typeof body.token !== 'string') throw new Error('invalid token')
await users.findOne({ resetToken: body.token })
```

- **Find:** `req.body`, `req.query` or `params` inside a filter, and `$set: req.body`, which also sets role or owner.
- **Clear:** A schema parser rejects everything but a string first. Casting by Mongoose does not.

## Write

### Send the change, not the copy (W1)

Two requests read the same array, and the second write erases the first.

```js
// Avoid: replaces whatever was added in between
const post = await posts.findOne({ _id })
await posts.updateOne({ _id }, { $set: { tags: [...post.tags, tag] } })

// Use: both tags survive
await posts.updateOne({ _id }, { $addToSet: { tags: tag } })
```

- **Find:** A `findOne` whose result is spread or edited and then written back, including `doc.save()`.
- **Clear:** The write matches a revision that every writer advances, and handles zero matches.

### Create once with a unique index (W3)

Checking first does not help, because both requests see nothing.

```js
// Avoid: two requests create two carts
if (!(await carts.findOne({ userId }))) await carts.insertOne({ userId, items: [] })

// Use: one cart, whoever wins
await carts.createIndex({ userId: 1 }, { unique: true })
await carts.updateOne({ userId }, { $setOnInsert: { items: [] } }, { upsert: true })
```

The server retries the losing upsert only when the filter is exactly the unique key. With any other field in the filter, expect error 11000 and read the document again.

- **Find:** `findOne` followed by `insertOne`, and `upsert: true` without a unique index on its filter.
- **Clear:** The identity is `_id`, which is already unique.

### Let errors leave the transaction (W5)

A failed operation has already aborted the transaction. If the callback swallows the error, `withTransaction` runs it again for up to 120 seconds. If it wraps a write conflict in a new `Error`, the retry never happens.

```js
// Avoid: the order is written outside the transaction, and the catch hides an abort
await session.withTransaction(async () => {
  await orders.insertOne(order)
  await holds.insertOne(hold, { session }).catch(() => {})
})

// Use: every operation takes the session, and errors reach the driver unchanged
await session.withTransaction(async () => {
  await orders.insertOne(order, { session })
  await holds.insertOne(hold, { session })
})
```

- **Find:** Calls without `session` inside a callback, `catch` blocks, and errors wrapped in a new `Error`.
- **Clear:** An audit record that should survive a rollback.

### Finish only the job you still hold (W6)

A slow worker can wake up after its lease expired and overwrite the worker that replaced it.

```js
// Avoid: anyone with the id can finish the job
await jobs.updateOne({ _id }, { $set: { status: 'done' } })

// Use: claim with a token, then require it
const now = new Date()
const job = await jobs.findOneAndUpdate(
  { $or: [{ status: 'queued' }, { status: 'running', lockedUntil: { $lt: now } }] },
  { $set: { status: 'running', token: new ObjectId(), lockedUntil: new Date(+now + 60000) } },
  { sort: { _id: 1 }, returnDocument: 'after' })
if (job) await jobs.updateOne({ _id: job._id, token: job.token }, { $set: { status: 'done' } })
```

- **Find:** A `find` for pending work followed by a separate update, and completions matched by id alone.
- **Clear:** One worker by design, or work that is safe to finish twice.

### Count capacity on one document (W7)

Two transactions can both count the last free seat and both insert, even with snapshot reads.

```js
// Avoid: nothing conflicts, so both commit
if ((await seats.countDocuments({ showId }, { session })) < limit)
  await seats.insertOne({ showId, userId }, { session })

// Use: both callers contend on the same counter
const { matchedCount } = await shows.updateOne({ _id: showId, free: { $gt: 0 } },
  { $inc: { free: -1 } }, { session })
if (!matchedCount) throw new Error('sold out')
await seats.insertOne({ showId, userId }, { session })
```

The same goes for any rule checked across documents, such as keeping one admin. A guard that is set to the value it already has does not conflict.

- **Find:** `countDocuments` or `.length` compared with a limit before an insert.
- **Clear:** The limit is advisory.

## Read

### Page from the last row (Q2)

Skipping reads every earlier row again, and rows with equal dates can repeat or go missing.

```js
// Avoid: page 500 reads 10,000 rows first
await posts.find({ blogId }).sort({ at: -1 }).skip(page * 20).limit(20).toArray()

// Use: seek past the last row, with the tie-breaker in the sort and the index
await posts.createIndex({ blogId: 1, at: -1, _id: -1 })
await posts.find({ blogId, $or: [{ at: { $lt: last.at } }, { at: last.at, _id: { $lt: last._id } }] })
  .sort({ at: -1, _id: -1 }).limit(20).toArray()
```

- **Find:** `.skip(` on a growing collection, and sorts that end on a field that is not unique.
- **Clear:** A small list whose total is bounded.

### Fetch children in one query (Q4)

```js
// Avoid: one query for each order
for (const order of list) order.user = await users.findOne({ _id: order.userId })

// Use: one query for the page
const found = await users.find({ _id: { $in: list.map((o) => o.userId) } }).toArray()
const byId = new Map(found.map((u) => [String(u._id), u]))
for (const order of list) order.user = byId.get(String(order.userId))
```

- **Find:** `await` on a query inside a loop, a resolver or `Promise.all(list.map(...))`.
- **Clear:** A fixed handful of lookups.

### Read your own write from the primary (M4)

A secondary can miss a write that a majority has already acknowledged. Majority read concern does not change that, and a one-node test set never shows it.

```js
// Avoid: still pending after the payment went through
await orders.updateOne({ _id }, { $set: { status: 'paid' } })
await orders.findOne({ _id }, { readPreference: 'secondaryPreferred' })

// Use: the primary has it
await orders.findOne({ _id }, { readPreference: 'primary' })
```

- **Find:** `readPreference` in connection strings, clients and calls.
- **Clear:** Reports that tolerate stated lag, or a causally consistent session with majority reads and writes.
