import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { relative, resolve, dirname } from "node:path";
import { zipSync, unzipSync } from "fflate";
import { marked } from "marked";
import assert from "node:assert/strict";

const root = "skills/mongodb-deslop";
const entries = {};
const pages = new Map();
const slug = (x) =>
  x === "SKILL.md" ? "index.html" : x.replaceAll("/", "-").replace(/\.md$/, ".html");
mkdirSync("dist/site", { recursive: true });
for (const f of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue;
  const path = resolve(f.parentPath, f.name);
  const name = relative(root, path);
  const raw = readFileSync(path);
  entries["mongodb-deslop/" + name] = raw;
  if (name.endsWith(".md")) {
    const md = raw.toString().replace(/^---\n[\s\S]*?\n---\n/, "");
    const title = md.match(/^# (.+)/m)[1];
    const html = marked.parse(md, {
      walkTokens(t) {
        if (t.type === "link" && !t.href.startsWith("https://"))
          t.href = slug(relative(root, resolve(root, dirname(name), t.href)));
      },
    });
    pages.set(slug(name), { title, html });
  }
}
const packed = zipSync(entries, { mtime: new Date(2020, 0, 1) });
const unpacked = unzipSync(packed);
assert.deepEqual(Object.keys(unpacked).sort(), Object.keys(entries).sort());
for (const [name, buf] of Object.entries(entries)) assert(buf.equals(unpacked[name]));
writeFileSync("dist/mongodb-deslop.skill", packed);
for (const [name, { title, html }] of pages) {
  const nav = [...pages]
    .map(
      ([link, p]) =>
        `<a href="${link}" ${name === link ? 'aria-current="page"' : ""}>${p.title}</a>`,
    )
    .join("");
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · MongoDB Deslop</title>
<style>
:root{color-scheme:light dark;--ink:light-dark(#16352f,#def1eb);--accent:light-dark(#05604b,#8be1c5);--line:light-dark(#ccdad4,#36554c)}
body{margin:auto;padding:clamp(1rem,4vw,4rem);max-width:78rem;color:var(--ink);background:light-dark(#fbfcfa,#10231f);font:17px/1.6 system-ui;display:grid;grid-template-columns:16rem minmax(0,1fr);gap:4vw}
nav a{display:block;padding:.42rem .75rem;font-size:.9rem;text-decoration:none;border-left:2px solid var(--line)}
a{color:var(--accent)}nav [aria-current]{border-color:var(--accent);font-weight:700}a:hover{text-decoration:underline}
h1,h2{line-height:1.16;letter-spacing:-.035em}h1{margin-top:0;font-size:clamp(2rem,4vw,3.4rem)}h2{margin-top:2em}li{margin:.75em 0}
pre,table{overflow:auto;display:block}pre{padding:1rem;border:1px solid var(--line)}table{border-collapse:collapse;font-size:.92rem}td,th{border-bottom:1px solid var(--line);text-align:left;padding:.7rem;vertical-align:top}main{overflow-wrap:anywhere}code{font-size:.9em}
@media(max-width:760px){body{display:block}nav{margin-bottom:2rem;display:flex;overflow:auto}nav a{white-space:nowrap}}
</style><nav aria-label="Guides">${nav}</nav><main>${html}</main></html>`;
  for (const m of page.matchAll(/href="([^"]+)"/g))
    assert(m[1].startsWith("https://") || pages.has(m[1]), m[1]);
  writeFileSync("dist/site/" + name, page);
}
console.log("Verified archive and", pages.size, "HTML pages");
