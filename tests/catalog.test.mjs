import { test } from "node:test";
import assert from "node:assert/strict";
import { compare } from "../scripts/catalog.mjs";
const expected = {
  items: {
    indexes: [
      {
        name: "k",
        key: { owner: 1, name: -1 },
        partialFilterExpression: { live: true },
        unique: true,
      },
    ],
  },
};
test("catalog normalizes server defaults without hiding semantic differences", () => {
  const observed = structuredClone(expected);
  observed.items.indexes.push({ name: "_id_", key: { _id: 1 }, v: 2 });
  Object.assign(observed.items.indexes[0], {
    background: true,
    v: 2,
    hidden: false,
    sparse: false,
  });
  assert.deepEqual(compare(expected, observed), []);
  for (const patch of [
    { unique: false },
    { partialFilterExpression: { live: false } },
    { expireAfterSeconds: 30 },
    { hidden: true },
    { key: { name: -1, owner: 1 } },
  ]) {
    const other = structuredClone(observed);
    Object.assign(other.items.indexes[0], patch);
    assert.deepEqual(compare(expected, other), [
      { collection: "items", change: "changed index", index: "k" },
    ]);
  }
});
test("catalog identifies missing and unexpected metadata without printing validator literals", () => {
  const diff = compare(
    { ...expected, legacy: { indexes: [] } },
    {
      items: {
        validator: { secret: "sensitive" },
        indexes: [{ name: "replacement", key: { n: 1 } }],
      },
      new: { indexes: [] },
    },
  );
  assert.deepEqual(
    diff.map((x) => x.change),
    ["changed validator", "missing index", "extra index", "missing collection", "extra collection"],
  );
  assert(!JSON.stringify(diff).includes("sensitive"));
});
test("catalog rejects malformed declarations and repeated names", () => {
  for (const invalid of [
    null,
    [],
    { a: {} },
    { a: { indexes: [{}, {}] } },
    { a: { indexes: [...expected.items.indexes, ...expected.items.indexes] } },
  ])
    assert.throws(() => compare(invalid, {}));
});
