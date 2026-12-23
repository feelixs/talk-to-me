// Shared by the server and the SessionStart hook.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const GUIDANCE = [
  "The user installed speak-aloud because they want to HEAR you as well as read you. Speaking is part of every response, not an optional extra: they should not have to ask.",
  "Call the speak tool (load it first if it is deferred) at these times:",
  "1) Just before your final written answer, every time: a spoken title for what you did or answered.",
  "2) During work with several steps, each time you finish one phase and move to the next: a spoken title for the phase you just finished. Send it in the same turn as the next phase's first tool call, so it costs no time. Skip it for quick tasks and do not narrate individual tool calls.",
  "Keep every message as short as a title or headline: about three to eight words, one phrase, then stop. Examples: 'Login bug fixed.' 'Tests passing, writing the report.' 'Lists change, tuples don't.' Leave details, reasons, numbers and next steps to the written response. Go longer only if you need the user to decide something, or they ask you to read something aloud.",
  "Write for the ear: plain spoken words, with no markdown, code, URLs or file paths. Never speak secrets.",
  "The written response must still be complete on its own. If the user asks for quiet, turn speech off with set_speech.",
].join(" ");

const OFF_GUIDANCE =
  "The user has turned speech off. Do not call the speak tool unless they turn it back on or ask you to say something aloud, in which case turn it on first with set_speech.";

// Speech is on unless this file exists, so every session shares one switch.
const stateDir = process.env.SPEAK_ALOUD_STATE_DIR || path.join(os.homedir(), ".speak-aloud");
const offFile = path.join(stateDir, "off");

const isOn = () => !fs.existsSync(offFile);

function setOn(on) {
  if (on) return fs.rmSync(offFile, { force: true });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(offFile, "");
}

const guidance = () => (isOn() ? GUIDANCE : OFF_GUIDANCE);

module.exports = { GUIDANCE, isOn, setOn, guidance };
