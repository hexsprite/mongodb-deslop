import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";

const port = Number(process.env.PROBE_PORT || 43971);
assert(Number.isInteger(port) && port > 1024 && port < 65535);
const host = "127.0.0.1";
const url = "http://" + host + ":" + port;
for (const p of [port, port + 1]) {
  const s = createServer().listen(p, host);
  await once(s, "listening");
  s.close();
  await once(s, "close");
}
const env = {
  ...process.env,
  METEOR_NO_RELEASE_CHECK: "1",
  METEOR_DISABLE_OPTIMISTIC_CACHING: "1",
  ROOT_URL: url,
};
for (const key of [
  "MONGO_URL",
  "MONGO_OPLOG_URL",
  "METEOR_SETTINGS",
  "DDP_DEFAULT_CONNECTION_URL",
  "METEOR_PACKAGE_DIRS",
])
  delete env[key];
const app = spawn("meteor", ["run", "--port", host + ":" + port, "--once"], {
  detached: true,
  stdio: "inherit",
  env,
  cwd: fileURLToPath(new URL("../runtime/", import.meta.url)),
});
const exited = once(app, "exit");
let browser;
try {
  const deadline = Date.now() + 420000;
  while (Date.now() < deadline) {
    if (app.exitCode !== null || app.signalCode)
      throw Error("Meteor exited before serving the fixture");
    if (
      await fetch(url, { signal: AbortSignal.timeout(1500) })
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(1000);
  }
  assert(Date.now() < deadline, "Meteor startup timed out");
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.probe?.connected());
  const call = (name) => page.evaluate((n) => window.probe.call(n), name);
  const subscribe = (name) => page.evaluate((n) => window.probe.subscribe(n), name);
  const stop = (name) =>
    page.evaluate((n) => {
      window.probe.stop(n);
    }, name);
  const snapshot = () => page.evaluate(() => window.probe.snapshot());
  const expectRows = async (expected) => {
    try {
      await page.waitForFunction(
        (rows) =>
          JSON.stringify(
            window.probe.snapshot().map((r) => [r._id, r.label ?? null, r.detail ?? null]),
          ) === JSON.stringify(rows),
        expected,
        { timeout: 20000 },
      );
    } catch (error) {
      console.error({ expected, actual: await snapshot() });
      throw error;
    }
  };
  const setup = await call("setup");
  console.log(setup);
  assert.deepEqual(setup, {
    one: 1,
    all: 3,
    touched: 1,
    batch: 3,
    untouched: true,
    indexed: true,
    release: "METEOR@3.6.4",
  });
  console.log("T1 T2 T7 — registered DDP method, update cardinality and startup index");
  await subscribe("empty");
  assert.deepEqual(await snapshot(), []);
  await subscribe("window");
  const initial = [
    ["a", "a", null],
    ["b", "b", null],
  ];
  await expectRows(initial);
  assert.deepEqual(Object.keys((await snapshot())[0]).sort(), ["_id", "label", "rank"]);
  await subscribe("detail");
  await expectRows([
    ["a", "a", "detaila"],
    ["b", "b", null],
    ["outside", null, "detailoutside"],
  ]);
  await stop("detail");
  await expectRows(initial);
  console.log("T4 T5 — empty readiness, projected subscription union, stop and limited client set");
  assert.deepEqual(await call("rejectEdit"), { error: "rejected", stubValue: "draft" });
  await expectRows(initial);
  assert.equal((await call("partial")).error, "interrupted");
  await expectRows([
    ["a", "committed", null],
    ["b", "b", null],
  ]);
  console.log("T3 — optimistic stub rollback and persistence after a subsequent error");
  await call("depart");
  await expectRows([
    ["b", "b", null],
    ["c", "c", null],
  ]);
  await call("restore");
  const restored = [
    ["a", "committed", null],
    ["b", "b", null],
  ];
  await expectRows(restored);
  await page.evaluate(() => window.probe.disconnect());
  await page.waitForFunction(() => !window.probe.connected());
  await page.evaluate(() => window.probe.reconnect());
  await page.waitForFunction(() => window.probe.connected());
  await expectRows(restored);
  await stop("window");
  await expectRows([]);
  await subscribe("window");
  await expectRows(restored);
  console.log("T6 — tied sort, window replacement, reconnect and resubscription");
} finally {
  await browser?.close();
  if (app.exitCode === null && !app.signalCode && app.pid) {
    process.kill(-app.pid, "SIGTERM");
    await Promise.race([exited, wait(8000, undefined, { ref: false })]);
    if (app.exitCode === null && !app.signalCode) process.kill(-app.pid, "SIGKILL");
  }
}
