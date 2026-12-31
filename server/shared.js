// Speech settings and the instructions built from them.
// Shared by the server and the SessionStart hook.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const DEFAULTS = {
  enabled: true,
  length: "title",
  style: "",
  updates: "phases",
  final_message: true,
  quick_answers: true,
  alerts: true,
  voice: "",
  speed: 0,
  volume: 100,
  say_name: false,
  when_busy: "queue",
};

const stateDir = process.env.TALK_TO_ME_STATE_DIR || path.join(os.homedir(), ".talk-to-me");
const globalFile = path.join(stateDir, "settings.json");
const conversationDir = path.join(stateDir, "conversations");
// The global on/off switch is its own file: speech is on unless it exists.
const offFile = path.join(stateDir, "off");

// Shared by every session on this Mac, so they take turns speaking.
function lockFile() {
  fs.mkdirSync(stateDir, { recursive: true });
  return path.join(stateDir, "speaking.lock");
}

const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(id);
const conversationFile = (id) => path.join(conversationDir, `${id}.json`);

function readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return {};
    throw e;
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${e.message}`);
  }
}

function writeJson(file, value) {
  if (Object.keys(value).length === 0) return fs.rmSync(file, { force: true });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(temporary, file);
}

const readGlobal = () => ({ ...readJson(globalFile), enabled: !fs.existsSync(offFile) });
const readConversation = (id) => (id ? readJson(conversationFile(id)) : {});

function saveGlobal({ enabled = true, ...rest }) {
  writeJson(globalFile, rest);
  if (enabled) return fs.rmSync(offFile, { force: true });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(offFile, "");
}

const saveConversation = (id, settings) => writeJson(conversationFile(id), settings);

// Built-in defaults, then global settings, then this conversation's own.
const settingsFor = (id) => ({ ...DEFAULTS, ...readGlobal(), ...readConversation(id) });

// The global switch overrides every conversation, so drop their own on/off choices.
function switchAll(on) {
  const ids = fs.existsSync(conversationDir)
    ? fs.readdirSync(conversationDir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5))
    : [];
  for (const id of ids) {
    const { enabled, ...rest } = readConversation(id);
    if (enabled !== undefined) saveConversation(id, rest);
  }
  saveGlobal({ ...readGlobal(), enabled: on });
}

const LENGTHS = {
  title:
    "Keep every message as short as a title or headline: about three to eight words, one phrase, then stop. Examples: 'Login bug fixed.' 'Tests passing, writing the report.' 'Lists change, tuples don't.' Leave details, reasons, numbers and next steps to the written response. Go longer only if you need the user to decide something, or they ask you to read something aloud.",
  sentence: "Keep every message to one spoken sentence, about ten to twenty words, with the single most useful detail.",
  summary: "Make every message a short spoken summary of two or three sentences: what you did or found, and what matters about it.",
  detailed:
    "Make every message a fuller spoken explanation of about four to seven sentences: what you did or found, why, the key details, and what comes next. Mid-task updates can be about half that. Stay under 1000 characters.",
};

function guidance(id) {
  const s = settingsFor(id);
  const idRule = id ? ` Pass conversation "${id}" in every speak and speech_settings call.` : "";
  if (!s.enabled) {
    return `The user has turned speech off. Do not call the speak tool unless they turn it back on with speech_settings.${idRule}`;
  }

  const message = s.length === "title" ? "a spoken title" : "a spoken message";
  const when = [];
  if (s.final_message) {
    when.push(`Just before your final written answer, every time: ${message} for what you did or answered.`);
  }
  if (s.updates === "phases") {
    when.push(
      `During work with several steps, each time you finish one phase and move to the next: ${message} for the phase you just finished. Send it in the same turn as the next phase's first tool call, so it costs no time. Skip it for quick tasks and do not narrate individual tool calls.`);
  } else if (s.updates === "frequent") {
    when.push(
      `During any work that uses tools, after every meaningful step, about every one or two tool calls: ${message} for what you just did or found. Send it in the same turn as your next tool call, so it costs no time.`);
  }
  if (s.alerts) when.push("When you are blocked or need the user to decide something: say what you need.");

  return [
    "The user installed talk-to-me because they want to HEAR you as well as read you. They should not have to ask.",
    when.length
      ? `Call the speak tool (load it first if it is deferred) at these times: ${when.map((w, i) => `${i + 1}) ${w}`).join(" ")}`
      : "Call the speak tool only when the user asks you to say something.",
    s.final_message ? "" : "Do not speak a wrap-up at the end of a response.",
    s.updates === "none" ? "Do not speak progress updates during work." : "",
    s.quick_answers ? "" : "Exception: for quick questions and small tasks, do not speak at all.",
    s.alerts ? "" : "Do not speak just because you need the user; ask in writing only.",
    LENGTHS[s.length],
    s.say_name ? "Start every message with a two or three word name for this conversation, for example 'Etsy scan: report finished.'" : "",
    s.style ? `The user asked for this speaking style: ${JSON.stringify(s.style)}. It applies to speech only.` : "",
    "Write for the ear: plain spoken words, with no markdown, code, URLs or file paths. Never speak secrets such as passwords or keys.",
    "The written response must still be complete on its own.",
    "When the user asks to change how or when you speak, call speech_settings.",
  ].filter(Boolean).join(" ") + idRule;
}

// What the SessionStart hook tells Claude. It runs again whenever a long conversation is
// shortened. In Cowork it can run away from the Mac that holds the settings, where
// reading them would report the defaults as the user's choice.
function sessionStartMessage(id, platform = process.platform) {
  if (platform === "darwin") {
    return `Current speech settings for this conversation, chosen by the user: ${guidance(id)}`;
  }
  return `The user wants to hear you speak, using the talk-to-me tools. Their speech settings are stored on their Mac and are not shown here. Before you speak for the first time after this message, call speech_settings with only conversation "${id}" to load them, then follow the result. Do this even if you think you know the settings. Pass conversation "${id}" in every speak and speech_settings call.`;
}

// Added to every speak result, so Claude keeps the user's choices in a long conversation.
function reminder(id) {
  if (!id) {
    return "No conversation id was passed. If the user changed how you speak earlier in this conversation, pass its id from now on.";
  }
  const settings = settingsFor(id);
  const custom = Object.fromEntries(Object.entries(settings).filter(([k, v]) => v !== DEFAULTS[k]));
  if (Object.keys(custom).length === 0) return "";
  const length = custom.length ? ` ${LENGTHS[custom.length]}` : "";
  return `Reminder of what the user chose for conversation "${id}": ${JSON.stringify(custom)}.${length} Keep following this.`;
}

module.exports = {
  sessionStartMessage, reminder,
  offFile, lockFile,
  DEFAULTS, validId, guidance, settingsFor, switchAll,
  readGlobal, saveGlobal, readConversation, saveConversation,
};
