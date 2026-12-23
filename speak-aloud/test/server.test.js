const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { setTimeout: sleep } = require("node:timers/promises");

// A fake `say` on PATH logs start/end, so tests are silent and can see overlap.
function start(t, { exitCode = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "speak-"));
  const log = path.join(dir, "log");
  fs.writeFileSync(log, "");
  fs.writeFileSync(path.join(dir, "say"),
    `#!/bin/sh\ntext=$(cat)\necho "start $text" >> "${log}"\nsleep 0.3\necho "end $text" >> "${log}"\nexit ${exitCode}\n`,
    { mode: 0o755 });
  const child = spawn(process.execPath, [path.join(__dirname, "../server/index.js")], {
    env: { ...process.env, PATH: `${dir}:/usr/bin:/bin`, SPEAK_ALOUD_STATE_DIR: path.join(dir, "state") }, stdio: ["pipe", "pipe", "ignore"],
  });
  t.after(() => child.kill());
  const waiting = new Map();
  readline.createInterface({ input: child.stdout }).on("line", (l) => {
    const m = JSON.parse(l);
    waiting.get(m.id)?.(m);
  });
  let id = 0;
  const call = (method, params) => new Promise((resolve) => {
    waiting.set(++id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  const lines = () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean);
  return {
    child, call, lines, dir,
    speak: (text) => call("tools/call", { name: "speak", arguments: { text } }),
    async until(n) {
      for (let i = 0; i < 100 && lines().length < n; i++) await sleep(50);
      return lines();
    },
  };
}

test("handshake returns instructions and the speak tool", async (t) => {
  const s = start(t);
  const init = await s.call("initialize", { protocolVersion: "2025-06-18" });
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.match(init.result.instructions, /speak tool/);
  const list = await s.call("tools/list");
  assert.deepEqual(list.result.tools.map((x) => x.name), ["speak", "set_speech"]);
});

test("returns before speech ends and never overlaps", async (t) => {
  const s = start(t);
  await s.speak("one");
  const second = await s.speak("-v two");
  assert.match(second.result.content[0].text, /Queued behind 1/);
  assert.ok(!s.lines().includes("end one"));
  assert.deepEqual(await s.until(4), ["start one", "end one", "start -v two", "end -v two"]);
});

test("rejects empty and oversized text", async (t) => {
  const s = start(t);
  assert.equal((await s.speak("  ")).result.isError, true);
  assert.equal((await s.speak("x".repeat(1001))).result.isError, true);
  assert.deepEqual(s.lines(), []);
});

test("a playback failure is reported on the next call", async (t) => {
  const s = start(t, { exitCode: 3 });
  await s.speak("one");
  await s.until(2);
  await sleep(100);
  const next = await s.speak("two");
  assert.equal(next.result.isError, true);
  assert.match(next.result.content[0].text, /exit code 3/);
});

test("current speech finishes after the host disconnects", async (t) => {
  const s = start(t);
  await s.speak("bye");
  s.child.stdin.end();
  assert.deepEqual(await s.until(2), ["start bye", "end bye"]);
});

test("toggle turns speech off, survives a restart, and turns back on", async (t) => {
  const s = start(t);
  const toggle = () => s.call("tools/call", { name: "set_speech", arguments: { state: "toggle" } });
  const hook = () => execFileSync(process.execPath, [path.join(__dirname, "../hooks/session-start.js")], {
    env: { ...process.env, SPEAK_ALOUD_STATE_DIR: path.join(s.dir, "state") }, encoding: "utf8",
  });
  assert.match(hook(), /want to HEAR you/);
  assert.match((await toggle()).result.content[0].text, /now OFF/);
  assert.match((await s.speak("silent")).result.content[0].text, /Not spoken/);
  assert.match(hook(), /turned speech off/);
  assert.match((await toggle()).result.content[0].text, /now ON/);
  await s.speak("loud");
  assert.deepEqual(await s.until(2), ["start loud", "end loud"]);
});
