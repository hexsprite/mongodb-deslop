import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname, relative } from "node:path";
import { parse } from "yaml";
import { marked } from "marked";
const root = "skills/mongodb-deslop";
const read = (p) => readFileSync(p, "utf8");
const files = readdirSync(root, { recursive: true, withFileTypes: true });
const docs = new Map();
for (const file of files) {
  assert(!file.isSymbolicLink());
  if (file.isDirectory()) continue;
  const name = relative(root, resolve(file.parentPath, file.name));
  assert.match(name, /^(SKILL\.md|agents\/openai\.yaml|references\/(packs\/)?[a-z-]+\.md)$/);
  const body = read(root + "/" + name);
  assert(
    !/\b(TODO|FIXME)\b|\/Users\/|\/home\/|https?:\/\/[^/\s]+\.ts\.net|[\w-]+:\/\/[^\s]+@/.test(
      body,
    ),
    name,
  );
  if (name.endsWith(".md")) docs.set(name, body);
}
const meta = parse(docs.get("SKILL.md").split("---")[1]);
assert.equal(meta.name, "mongodb-deslop");
assert(meta.description.length > 20 && meta.description.length < 1024);
assert(parse(read(root + "/agents/openai.yaml")).interface.display_name);
const pkg = JSON.parse(read("package.json"));
const plugin = JSON.parse(read(".claude-plugin/plugin.json"));
const marketplace = JSON.parse(read(".claude-plugin/marketplace.json"));
assert.equal(pkg.version, plugin.version);
assert.equal(plugin.name, meta.name);
assert.equal(marketplace.plugins[0].name, plugin.name);
assert.equal(marketplace.plugins[0].source, "./");
const seen = new Set();
function visit(name) {
  if (seen.has(name)) return;
  seen.add(name);
  assert(docs.has(name), "Missing document " + name);
  marked.walkTokens(marked.lexer(docs.get(name)), (t) => {
    if (t.type === "code" && t.lang === "json") JSON.parse(t.text);
    if (t.type === "code" && t.lang === "js") new (async () => {}).constructor(t.text);
    if (t.type === "link" && !t.href.startsWith("https://")) {
      visit(relative(root, resolve(root, dirname(name), t.href)));
    }
  });
}
visit("SKILL.md");
assert.equal(seen.size, docs.size, "Unlinked reference");
const rules = ["core", "meteor"].flatMap((file) =>
  Array.from(docs.get("references/" + file + ".md").matchAll(/^- \*\*([A-Z]\d+) /gm), (m) => m[1]),
);
const rows = Array.from(
  docs.get("references/triage.md").matchAll(/^\| ([A-Z]\d+) \| (.+)$/gm),
  (m) => {
    assert.equal(m[2].split("|").filter((c) => c.trim()).length, 3);
    return m[1];
  },
);
const expected = Object.entries({ D: 8, W: 8, Q: 5, M: 4, T: 7 }).flatMap(([letter, count]) =>
  Array.from({ length: count }, (_, i) => letter + (i + 1)),
);
assert.deepEqual(rules.sort(), expected.sort());
assert.deepEqual(rows.sort(), expected);
const tests = read("tests/fixtures.test.mjs");
for (const id of expected.filter((x) => !x.startsWith("T")))
  assert(new RegExp("\\b" + id + "\\b").test(tests), id);
console.log(rules.length, "rules and triage pairs,", docs.size, "linked guides");
