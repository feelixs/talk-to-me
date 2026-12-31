const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { setTimeout: sleep } = require("node:timers/promises");

// A fake `say` on PATH logs start/end, so tests are silent and can see overlap.
function start(t, { exitCode = 0, dir = fs.mkdtempSync(path.join(os.tmpdir(), "speak-")) } = {}) {
  const log = path.join(dir, "log");
  const argLog = path.join(dir, "args");
  fs.appendFileSync(log, "");
  fs.writeFileSync(path.join(dir, "say"), `#!/bin/sh
if [ "$2" = "?" ]; then
  echo "Daniel              en_GB    # Hello! My name is Daniel."
  echo "Eddy (English (UK)) en_GB    # Hello! My name is Eddy."
  exit 0
fi
echo "say $*" >> "${argLog}"
text=$(cat)
echo "start $text" >> "${log}"
sleep 0.3
echo "end $text" >> "${log}"
exit ${exitCode}
`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "afplay"), `#!/bin/sh\necho "afplay $1 $2" >> "${argLog}"\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${dir}:/usr/bin:/bin`, TALK_TO_ME_STATE_DIR: path.join(dir, "state") };
  delete env.CLAUDE_CODE_SESSION_ID;
  const child = spawn(process.execPath, [path.join(__dirname, "../server/index.js")], {
    env, stdio: ["pipe", "pipe", "ignore"],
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
  const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : []);
  const lines = () => read(log);
  return {
    child, call, lines, dir,
    args: () => read(argLog),
    speak: (text, conversation) => call("tools/call", { name: "speak", arguments: { text, conversation } }),
    set: async (args) => {
      const { result } = await call("tools/call", { name: "speech_settings", arguments: args });
      return { text: result.content[0].text, isError: result.isError };
    },
    hook: (session_id) => execFileSync(process.execPath, [path.join(__dirname, "../hooks/session-start.js")], {
      env, input: JSON.stringify({ session_id }), encoding: "utf8",
    }),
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
  assert.deepEqual(list.result.tools.map((x) => x.name), ["speak", "speech_settings"]);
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

test("toggle switches every conversation and overrides their own choice", async (t) => {
  const s = start(t);
  await s.set({ conversation: "a", enabled: true });
  assert.match(s.hook("a"), /want to HEAR you/);
  assert.match((await s.set({ conversation: "b", toggle: true })).text, /now OFF/);
  for (const id of ["a", "b"]) {
    assert.match(s.hook(id), /turned speech off/);
    assert.match((await s.speak("silent", id)).result.content[0].text, /Not spoken/);
  }
  assert.match((await s.set({ conversation: "a", toggle: true })).text, /now ON/);
  await s.speak("loud", "b");
  assert.deepEqual(await s.until(2), ["start loud", "end loud"]);
});

test("conversation settings stay separate and beat global ones", async (t) => {
  const s = start(t);
  assert.match((await s.set({ conversation: "a", length: "detailed" })).text, /this conversation only/);
  assert.match(s.hook("a"), /four to seven sentences/);
  assert.match(s.hook("b"), /three to eight words/);
  await s.set({ conversation: "b", scope: "everywhere", length: "sentence", updates: "none" });
  assert.match(s.hook("a"), /four to seven sentences/);
  assert.match(s.hook("a"), /Do not speak progress updates/);
  assert.match(s.hook("c"), /one spoken sentence/);
  await s.set({ conversation: "a", reset: true });
  assert.match(s.hook("a"), /one spoken sentence/);
  await s.set({ conversation: "a", scope: "everywhere", reset: true });
  assert.match(s.hook("a"), /three to eight words/);
});

test("a global change also applies where the conversation had its own value", async (t) => {
  const s = start(t);
  await s.set({ conversation: "a", length: "detailed" });
  await s.set({ conversation: "a", scope: "everywhere", length: "sentence" });
  assert.match(s.hook("a"), /one spoken sentence/);
});

test("without an id, a conversation is issued one", async (t) => {
  const s = start(t);
  const { text } = await s.set({ say_name: true });
  const id = text.match(/Pass conversation "(c-[^"]+)"/)[1];
  assert.match(s.hook(id), /name for this conversation/);
  assert.doesNotMatch(s.hook("other"), /name for this conversation/);
});

test("voice, speed and volume reach the audio commands", async (t) => {
  const s = start(t);
  await s.set({ conversation: "a", voice: "daniel", speed: 250 });
  await s.speak("one", "a");
  await s.until(2);
  await s.set({ conversation: "a", volume: 40 });
  await s.speak("two", "a");
  await s.until(4);
  for (let i = 0; i < 40 && s.args().length < 3; i++) await sleep(50);
  const [plain, quiet, player] = s.args();
  assert.equal(plain, "say -v Daniel -r 250");
  assert.match(quiet, /^say -v Daniel -r 250 -o .*speech\.aiff$/);
  assert.equal(player, "afplay -v 0.4");
});

test("bad values are refused and change nothing", async (t) => {
  const s = start(t);
  for (const bad of [
    { voice: "Nobody" }, { speed: 50 }, { volume: 101 }, { length: "epic" },
    { enabled: "no" }, { style: "x".repeat(301) }, { pitch: 3 }, { conversation: "../x", length: "title" },
  ]) assert.equal((await s.set({ conversation: "a", ...bad })).isError, true, JSON.stringify(bad));
  assert.match((await s.set({ voice: "?" })).text, /Eddy \(English \(UK\)\) \[en_GB\]/);
  assert.equal(fs.existsSync(path.join(s.dir, "state")), false);
});

test("replace cuts off this conversation's older message, not another's", async (t) => {
  const s = start(t);
  await s.set({ conversation: "a", when_busy: "replace" });
  await s.speak("old", "a");
  await s.until(1);
  const next = await s.speak("new", "a");
  assert.equal(next.result.isError, false);
  assert.deepEqual(await s.until(3), ["start old", "start new", "end new"]);
  await s.speak("theirs", "b");
  await s.until(4);
  await s.speak("mine", "a");
  assert.deepEqual((await s.until(7)).slice(3), ["start theirs", "end theirs", "start mine", "end mine"]);
});

test("separate sessions take turns, even after one closes", async (t) => {
  const a = start(t);
  const others = [start(t, { dir: a.dir }), start(t, { dir: a.dir })];
  await Promise.all([a, ...others].flatMap((s, i) => [s.speak(`${i}-first`), s.speak(`${i}-second`)]));
  const lines = await a.until(12);
  assert.equal(lines.length, 12);
  for (let i = 0; i < 12; i += 2) assert.equal(lines[i].replace("start", "end"), lines[i + 1]);

  await a.speak("closing");
  a.child.stdin.end();
  await a.until(13);
  await others[0].speak("next");
  assert.deepEqual((await a.until(16)).slice(12), ["start closing", "end closing", "start next", "end next"]);
});

test("a killed speaker does not block other sessions", async (t) => {
  const a = start(t);
  const b = start(t, { dir: a.dir });
  await a.set({ conversation: "a", when_busy: "replace" });
  await a.speak("old", "a");
  await a.until(1);
  await b.speak("theirs", "b");
  await a.speak("new", "a");
  const lines = await a.until(5);
  assert.deepEqual([...lines].sort(), ["end new", "end theirs", "start new", "start old", "start theirs"]);
  assert.equal(lines[1].replace("start", "end"), lines[2]);
});

test("turning speech off silences messages waiting in other sessions", async (t) => {
  const a = start(t);
  const b = start(t, { dir: a.dir });
  await a.speak("one");
  await a.until(1);
  await b.speak("waiting");
  await a.set({ conversation: "a", toggle: true });
  await sleep(1000);
  assert.deepEqual(a.lines(), ["start one", "end one"]);
});

test("speak results remind Claude of custom settings only", async (t) => {
  const s = start(t);
  const say = async (id) => (await s.speak("hi", id)).result.content[0].text;
  assert.doesNotMatch(await say("a"), /Reminder/);
  await s.set({ conversation: "a", length: "detailed", style: "be funny" });
  assert.match(await say("a"), /Reminder .*"a".*"length":"detailed","style":"be funny".*four to seven sentences/);
  assert.doesNotMatch(await say("b"), /Reminder/);
  assert.match(await say(undefined), /No conversation id was passed/);
});

test("away from the Mac, the hook asks Claude to load settings instead of guessing", () => {
  const { sessionStartMessage } = require("../server/shared.js");
  const message = sessionStartMessage("abc", "linux");
  assert.match(message, /call speech_settings with only conversation "abc"/);
  assert.doesNotMatch(message, /three to eight words|chosen by the user/);
});
