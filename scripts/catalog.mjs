import { MongoClient, BSON } from "mongodb";
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";

const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function indexMap(indexes) {
  if (!Array.isArray(indexes)) throw Error("Expected index array");
  const result = new Map();
  for (const item of indexes) {
    if (
      !object(item) ||
      !object(item.key) ||
      !Object.keys(item.key).length ||
      typeof item.name !== "string" ||
      !item.name ||
      result.has(item.name)
    )
      throw Error("Invalid index");
    const { name, key, v, ns, background, ...options } = item;
    for (const field of ["unique", "sparse", "hidden"])
      if (options[field] === false) delete options[field];
    if (name !== "_id_") result.set(name, { key: Object.entries(key), ...options });
  }
  return result;
}

export async function catalog(db) {
  const collections = {};
  for (const { name, options } of await db.listCollections({ type: "collection" }).toArray()) {
    if (name.startsWith("system.")) continue;
    Object.defineProperty(collections, name, {
      enumerable: true,
      value: {
        validator: options?.validator ?? {},
        validationLevel: options?.validationLevel ?? "strict",
        validationAction: options?.validationAction ?? "error",
        indexes: await db.collection(name).listIndexes().toArray(),
      },
    });
  }
  return collections;
}

export function compare(expected, observed) {
  if (!object(expected) || !object(observed)) throw Error("Expected collection maps");
  const changes = [];
  for (const name of [...new Set([...Object.keys(expected), ...Object.keys(observed)])].sort()) {
    const report = (change, index) =>
      changes.push({ collection: name, change, ...(index ? { index } : {}) });
    const [left, right] = [expected, observed].map((map) => {
      if (!Object.hasOwn(map, name)) return;
      const item = map[name];
      if (
        !object(item) ||
        !object(item.validator ?? {}) ||
        Object.keys(item).some(
          (k) => !["validator", "validationAction", "validationLevel", "indexes"].includes(k),
        )
      )
        throw Error("Invalid collection");
      return {
        validator: item.validator ?? {},
        validationAction: item.validationAction ?? "error",
        validationLevel: item.validationLevel ?? "strict",
        indexes: indexMap(item.indexes),
      };
    });
    if (!left || !right) {
      report(left ? "missing collection" : "extra collection");
      continue;
    }
    for (const key of ["validator", "validationLevel", "validationAction"]) {
      if (!isDeepStrictEqual(left[key], right[key])) report("changed " + key);
    }
    for (const key of [...new Set([...left.indexes.keys(), ...right.indexes.keys()])].sort()) {
      if (!left.indexes.has(key)) report("extra index", key);
      else if (!right.indexes.has(key)) report("missing index", key);
      else if (!isDeepStrictEqual(left.indexes.get(key), right.indexes.get(key)))
        report("changed index", key);
    }
  }
  return changes;
}

const read = async (path) => BSON.EJSON.parse(await readFile(path, "utf8"));
async function main([manifest, source, dbName, ...rest]) {
  if (!manifest || !source || rest.length || (source === "--live" ? !dbName : dbName !== undefined))
    throw Error("Invalid arguments");
  const expected = await read(manifest);
  let actual;
  if (source === "--live") {
    const client = new MongoClient(process.env.DESLOP_READ_URI, {
      maxPoolSize: 1,
      serverSelectionTimeoutMS: 5000,
      timeoutMS: 15000,
    });
    try {
      actual = await catalog(client.db(dbName));
    } finally {
      await client.close();
    }
  } else actual = await read(source);
  const changes = compare(expected, actual);
  console.log(JSON.stringify(changes, null, 2));
  if (changes.length) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => {
    console.error(
      "Catalog check failed. Check manifest, snapshot or read-only access. Usage: npm run catalog -- expected.json observed.json | expected.json --live DB",
    );
    process.exitCode = 2;
  });
}
