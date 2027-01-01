import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoClient, Long, Decimal128 } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { catalog, compare } from "../scripts/catalog.mjs";

let server, client, db;
const version = process.env.MONGOMS_VERSION || "8.0.29";
before(
  async () => {
    server = await MongoMemoryReplSet.create({
      binary: { version },
      replSet: { count: 1, ip: "127.0.0.1", storageEngine: "wiredTiger" },
    });
    client = await MongoClient.connect(server.getUri(), { monitorCommands: true });
    db = client.db("fixtures");
    const info = await db.admin().serverInfo();
    assert.equal(info.version, version);
    console.log("Disposable replica set", info.version);
  },
  { timeout: 240000 },
);
after(async () => {
  try {
    await client?.close();
  } finally {
    await server?.stop();
  }
});

test("D1 D2 — bound a live history and preserve an immutable snapshot", async () => {
  const c = db.collection("history");
  await c.insertOne({ _id: 1, current: 1, atPurchase: 1, history: [] });
  for (const i of [1, 2, 3]) await c.updateOne({}, { $push: { history: i } });
  assert.equal((await c.findOne()).history.length, 3);
  await c.updateOne({}, { $set: { current: 4 }, $push: { history: { $each: [4], $slice: -2 } } });
  assert.deepEqual(await c.findOne(), { _id: 1, current: 4, atPurchase: 1, history: [3, 4] });
});

test("D3 D7 — distinguish open, absent and completed with a date-only history", async () => {
  const c = db.collection("states");
  await c.insertMany([{ done: false }, { done: null }, {}, { done: new Date() }]);
  assert.equal(await c.countDocuments({ done: { $ne: false } }), 3);
  assert.equal(await c.countDocuments({ done: { $type: "date" } }), 1);
  assert.equal(await c.countDocuments({ done: { $exists: true, $in: [false, null] } }), 2);
  assert.equal(await c.countDocuments({ done: undefined }, { ignoreUndefined: true }), 4);
  assert.throws(() => {
    const owner = undefined;
    if (!owner) throw Error("missing owner");
  }, /missing owner/);
});

test("D4 D8 W3 — scoped identity, soft delete, replay and genuine duplicate", async () => {
  const c = db.collection("claims");
  await c.createIndex(
    { owner: 1, key: 1 },
    { unique: true, partialFilterExpression: { live: true } },
  );
  const q = { owner: 1, key: "x", live: true };
  await c.insertOne({ ...q, live: false });
  await Promise.all(
    [1, 2].map(() => c.updateOne(q, { $setOnInsert: { payload: "a" } }, { upsert: true })),
  );
  assert.equal(await c.countDocuments(q), 1);
  await assert.rejects(c.insertOne({ ...q, payload: "b" }), { code: 11000 });
  await c.insertOne({ ...q, owner: 2 });
  assert.equal(await c.countDocuments({ owner: 1 }), 2);
});

test("D5 W1 — moving after enumeration invalidates the delete predicate", async () => {
  const c = db.collection("moves");
  for (const scoped of [false, true]) {
    await c.insertOne({ _id: scoped, owner: 1, group: "a" });
    const { _id } = await c.findOne({ owner: 1, group: "a" });
    await c.updateOne({ _id }, { $set: { group: "b" } });
    const result = await c.deleteOne(scoped ? { _id, owner: 1, group: "a" } : { _id });
    assert.equal(result.deletedCount, scoped ? 0 : 1);
  }
});

test("W1 — stale replacements lose edits while atomic set additions converge", async () => {
  const c = db.collection("exceptions");
  await c.insertOne({ days: [] });
  const { days } = await c.findOne();
  for (const day of [1, 2]) await c.updateOne({}, { $set: { days: [...days, day] } });
  assert.deepEqual((await c.findOne()).days, [2]);
  for (const day of [1, 2, 2]) await c.updateOne({}, { $addToSet: { days: day } });
  assert.deepEqual((await c.findOne()).days.sort(), [1, 2]);
});

test("W2 T2 — one versus many and an unrelated record", async () => {
  const c = db.collection("batch");
  await c.insertMany([{ team: 1 }, { team: 1 }, { team: 2 }]);
  const update = { $set: { released: true } };
  assert.equal((await c.updateOne({ team: 1 }, update)).matchedCount, 1);
  const result = await c.updateMany({ team: 1 }, update);
  assert.deepEqual([result.matchedCount, result.modifiedCount], [2, 1]);
  assert.equal(await c.countDocuments({ team: 2, released: true }), 0);
});

test("W4 M2 — retry the outer operation after interruption", async () => {
  const c = db.collection("jobs");
  for (const safe of [false, true]) {
    await c.insertOne({ _id: safe, pending: true });
    async function run(crash) {
      if (!(await c.findOne({ _id: safe, pending: true }))) return;
      const finish = () => c.updateOne({ _id: safe }, { $unset: { pending: 1 } });
      if (!safe) await finish();
      if (crash) throw Error("interrupted");
      await c.updateOne({ _id: safe }, { $set: { done: true } });
      if (safe) await finish();
    }
    await assert.rejects(run(true), /interrupted/);
    await run(false);
    assert.equal(Boolean((await c.findOne({ _id: safe })).done), safe);
  }
});

test("W5 T3 — a leaked write survives abort, shared session rolls back both", async () => {
  const c = db.collection("atomic");
  await c.insertMany([{ _id: 1 }, { _id: 2 }]);
  for (const leak of [true, false]) {
    await c.updateMany({}, { $set: { updated: false } });
    await client.withSession(async (session) => {
      await assert.rejects(
        session.withTransaction(async () => {
          await c.updateOne({ _id: 1 }, { $set: { updated: true } }, { session });
          await c.updateOne({ _id: 2 }, { $set: { updated: true } }, leak ? {} : { session });
          throw Error("abort");
        }),
        /abort/,
      );
    });
    assert.equal(await c.countDocuments({ updated: true }), Number(leak));
  }
});

test("W6 — reclaim work and reject stale completions even with a frozen timestamp", async () => {
  const c = db.collection("leases");
  const time = new Date(0);
  await c.insertOne({ _id: 1, time, revision: 0 });
  for (const revision of [0, 1])
    await c.updateOne({ revision }, { $inc: { revision: 1 }, $set: { time } });
  assert.equal((await c.updateOne({ time }, { $set: { stale: true } })).matchedCount, 1);
  assert.equal((await c.updateOne({ revision: 1 }, { $set: { done: true } })).matchedCount, 0);
  assert.equal((await c.updateOne({ revision: 2 }, { $set: { done: true } })).matchedCount, 1);
});

test("W7 — two clients race for the last slot", async () => {
  const c = db.collection("capacity");
  await c.insertOne({ free: 1 });
  const snapshots = await Promise.all([c.findOne(), c.findOne()]);
  for (const { free } of snapshots) if (free > 0) await c.updateOne({}, { $inc: { free: -1 } });
  assert.equal((await c.findOne()).free, -1);
  await c.updateOne({}, { $set: { free: 1 } });
  const results = await Promise.all(
    [1, 2].map(() => c.updateOne({ free: { $gt: 0 } }, { $inc: { free: -1 } })),
  );
  assert.equal(
    results.reduce((n, r) => n + r.matchedCount, 0),
    1,
  );
});

test("W8 — replay a lost acknowledgement without applying the delta twice", async () => {
  const c = db.collection("ledger");
  await c.insertOne({ count: 0 });
  for (let i = 0; i < 2; i++) await c.updateOne({}, { $inc: { count: 1 } });
  assert.equal((await c.findOne()).count, 2);
  for (let i = 0; i < 2; i++)
    await c.updateOne({ last: { $ne: "op" } }, { $set: { last: "op" }, $inc: { count: 1 } });
  assert.equal((await c.findOne()).count, 3);
  // One stored token covers only adjacent retries. Intervening operations need durable receipts.
});

test("D6 — preserve exact BSON values beyond safe JS integers", async () => {
  const c = db.collection("precision");
  const exact = "9007199254740993";
  await c.insertOne({ n: Long.fromString(exact), price: Decimal128.fromString("0.10") });
  const row = await c.findOne({}, { promoteLongs: false });
  assert.notEqual(String(row.n.toNumber()), exact);
  assert.equal(row.n.toString(), exact);
  assert.equal(row.price.toString(), "0.10");
});

test("Q1 Q2 Q3 — tied keys and a sort supplied by a compound index", async () => {
  const c = db.collection("pages");
  const at = new Date();
  await c.insertMany([1, 2, 3].map((_id) => ({ _id, owner: 1, at })));
  const key = { owner: 1, at: -1, _id: -1 };
  await c.createIndex(key);
  const page = (q) =>
    c
      .find({ owner: 1, ...q })
      .sort({ at: -1, _id: -1 })
      .hint(key)
      .limit(2);
  const rows = await page({}).toArray();
  assert.deepEqual(
    rows.map((x) => x._id),
    [3, 2],
  );
  assert.equal((await page({ at: { $lt: at } }).toArray()).length, 0);
  const next = await page({
    $or: [{ at: { $lt: at } }, { at, _id: { $lt: rows[1]._id } }],
  }).toArray();
  assert.deepEqual(
    next.map((x) => x._id),
    [1],
  );
  const stats = (await page({}).explain("executionStats")).executionStats;
  assert.equal(stats.nReturned, 2);
  assert.doesNotMatch(JSON.stringify(stats.executionStages), /"stage":"SORT"/);
});

test("Q4 — count driver commands for a loop and a bounded batch", async () => {
  const c = db.collection("fanout");
  const ids = [1, 2, 3];
  await c.insertMany(ids.map((_id) => ({ _id })));
  let calls = 0;
  const count = (e) => {
    if (e.command.find === "fanout") calls++;
  };
  client.on("commandStarted", count);
  try {
    for (const _id of ids) await c.findOne({ _id });
    assert.equal(calls, 3);
    calls = 0;
    assert.equal((await c.find({ _id: { $in: ids } }).toArray()).length, 3);
    assert.equal(calls, 1);
  } finally {
    client.off("commandStarted", count);
  }
});

test("M1 M4 — migrate a legacy row, then enforce and inspect a validator", async () => {
  const c = db.collection("upgrade");
  await c.insertOne({ legacy: 1 });
  await c.updateMany({ count: { $exists: false } }, [{ $set: { count: "$legacy" } }]);
  const validator = {
    $jsonSchema: {
      bsonType: "object",
      required: ["count"],
      properties: { count: { bsonType: "int" } },
    },
  };
  await db.command({ collMod: "upgrade", validator });
  await c.insertOne({ count: 2 });
  await assert.rejects(c.insertOne({ count: "2" }), { code: 121 });
  await c.createIndex({ count: 1, legacy: -1 }, { name: "ordered", unique: true });
  const observed = { upgrade: (await catalog(db)).upgrade };
  const expected = {
    upgrade: {
      validator,
      indexes: [{ key: { count: 1, legacy: -1 }, unique: true, name: "ordered" }],
    },
  };
  assert.deepEqual(compare(expected, observed), []);
  expected.upgrade.indexes[0].key = { legacy: -1, count: 1 };
  expected.upgrade.validationLevel = "moderate";
  assert.deepEqual(
    compare(expected, observed).map((x) => x.change),
    ["changed validationLevel", "changed index"],
  );
});

test("M3 — logical expiry works before physical cleanup", async () => {
  const c = db.collection("expiry");
  const now = new Date("2040-01-02");
  await c.insertMany([{ until: new Date("2040-01-01") }, { until: new Date("2040-01-03") }, {}]);
  assert.equal(await c.countDocuments({}), 3);
  assert.equal(await c.countDocuments({ until: { $gt: now } }), 1);
});

test("Q5 — checkout budget bounds waiting behind a busy connection", async () => {
  const small = new MongoClient(server.getUri(), {
    maxPoolSize: 1,
    waitQueueTimeoutMS: 150,
    monitorCommands: true,
  });
  try {
    await small.connect();
    const conn = small.db("fixtures");
    const stream = conn.watch([], { maxAwaitTimeMS: 1500 });
    try {
      const started = new Promise((resolve) => {
        const listener = (e) => {
          if (e.commandName === "getMore") {
            small.off("commandStarted", listener);
            resolve();
          }
        };
        small.on("commandStarted", listener);
      });
      const poll = stream.tryNext();
      await Promise.race([
        started,
        poll.then(() => {
          throw Error("No blocking getMore");
        }),
      ]);
      await assert.rejects(conn.command({ ping: 1 }), { name: "MongoWaitQueueTimeoutError" });
      await poll;
      assert.equal((await conn.command({ ping: 1 })).ok, 1);
    } finally {
      await stream.close();
    }
  } finally {
    await small.close();
  }
});

test("W3 W8 — an immutable receipt distinguishes a conflicting retry from a later edit", async () => {
  const c = db.collection("receipts");
  await c.insertOne({ _id: "operation", original: "first", current: "edited" });
  const retry = async (text) => {
    const saved = await c.findOne({ _id: "operation" });
    if (saved.original !== text) throw Error("conflicting payload");
    return saved._id;
  };
  assert.equal(await retry("first"), "operation");
  await assert.rejects(retry("different"), /conflicting payload/);
  assert.equal((await c.findOne()).current, "edited");
  await c.updateOne({}, { $unset: { current: 1 } });
  assert.equal(await retry("first"), "operation");
  assert.equal((await c.findOne()).current, undefined);
});

test("T4 T5 — a merged local view needs its own scope and window", async () => {
  const c = db.collection("merged");
  await c.insertMany([
    { _id: 1, group: "a" },
    { _id: 2, group: "b" },
    { _id: 3, group: "a" },
  ]);
  const merged = await c.find().sort({ _id: 1 }).toArray();
  assert.deepEqual(
    merged.map((r) => r._id),
    [1, 2, 3],
  );
  const q = { group: "a" };
  const view = await c.find(q).sort({ _id: 1 }).limit(1).toArray();
  assert.deepEqual(
    view.map((r) => r._id),
    [1],
  );
  assert.equal(await c.countDocuments(q), 2);
});

test("T6 — a change stream reports a departure, requery fills the limited window", async () => {
  const c = db.collection("live");
  await c.insertMany([
    { _id: 1, active: true },
    { _id: 2, active: true },
  ]);
  const first = () => c.find({ active: true }).sort({ _id: 1 }).limit(1).next();
  assert.equal((await first())._id, 1);
  const stream = c.watch([], { maxAwaitTimeMS: 100 });
  try {
    await stream.tryNext();
    await c.updateOne({ _id: 1 }, { $set: { active: false } });
    let event;
    for (let i = 0; i < 25 && !event; i++) event = await stream.tryNext();
    assert.equal(event?.documentKey._id, 1);
    assert.equal((await first())._id, 2);
  } finally {
    await stream.close();
  }
});

test("M3 T7 — assert the installed TTL policy independently from the application clock", async () => {
  const c = db.collection("clocks");
  await c.createIndex({ createdAt: 1 }, { name: "cleanup", expireAfterSeconds: 120 });
  const index = (await c.listIndexes().toArray()).find((i) => i.name === "cleanup");
  const fakeTime = Date.UTC(1980, 0, 1);
  const dbTime = (await db.command({ hello: 1 })).localTime;
  assert(dbTime.getTime() > fakeTime + index.expireAfterSeconds * 1000);
});
