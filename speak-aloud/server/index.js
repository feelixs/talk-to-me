// Minimal MCP stdio server exposing one tool: speak.
// stdout carries the protocol, so diagnostics must go to stderr.
const { spawn } = require("node:child_process");
const readline = require("node:readline");

const VERSION = "0.1.0";
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_CHARS = 1000;

const GUIDANCE = [
  "The user installed speak-aloud because they want to HEAR you as well as read you. Speaking is part of every response, not an optional extra: they should not have to ask.",
  "Call the speak tool (load it first if it is deferred) at these times:",
  "1) Just before your final written answer, every time, with a one or two sentence spoken summary.",
  "2) During work with several steps, each time you finish one phase and move to the next: one short sentence on what you found or finished and what is next. Send it in the same turn as the next phase's first tool call, so it costs no time. The user may be away from the screen, so do not save everything for the end. Skip it for quick tasks and do not narrate individual tool calls.",
  "Write for the ear: plain conversational sentences, with no markdown, code, URLs or file paths. Never speak secrets.",
  "The written response must still be complete on its own. If the user asks for quiet, stop speaking.",
].join(" ");

const TOOL = {
  name: "speak",
  title: "Speak aloud",
  description: `Say text aloud through the user's speakers. Returns immediately while the audio plays, so keep working; messages queue and do not overlap. ${GUIDANCE}`,
  inputSchema: {
    type: "object",
    properties: {
      text: {
        type: "string",
        minLength: 1,
        maxLength: MAX_CHARS,
        description: "The exact words to say, written for listening. Usually one or two sentences.",
      },
    },
    required: ["text"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};

const queue = [];
let speaking = false;
let lastError = null;

function playNext() {
  if (speaking || queue.length === 0) return;
  speaking = true;
  let finished = false;
  const finish = (error) => {
    if (finished) return;
    finished = true;
    if (error) {
      lastError = error;
      console.error(`speak-aloud: ${error}`);
    }
    speaking = false;
    playNext();
  };

  // Text goes through stdin so it can never be parsed as a command-line option.
  // Detached, so the current sentence can finish if the host closes the server.
  const child = spawn("say", [], { stdio: ["pipe", "ignore", "ignore"], detached: true });
  child.on("error", (e) => finish(`could not run "say": ${e.message}`));
  child.on("exit", (code, signal) =>
    finish(code === 0 ? null : `"say" stopped with ${signal ?? `exit code ${code}`}`));
  child.stdin.on("error", (e) => console.error(`speak-aloud: ${e.message}`));
  child.stdin.end(queue.shift());
}

function speak(args) {
  const reply = (text, isError = false) => ({ content: [{ type: "text", text }], isError });
  const text = typeof args?.text === "string" ? args.text.trim() : "";
  if (!text) return reply("text must be a non-empty string.", true);
  if (text.length > MAX_CHARS) {
    return reply(`text is ${text.length} characters; the limit is ${MAX_CHARS}. Shorten it.`, true);
  }

  const ahead = queue.length + (speaking ? 1 : 0);
  queue.push(text);
  playNext();

  // Playback is asynchronous, so a failure is reported on the following call.
  const previous = lastError;
  lastError = null;
  if (previous) return reply(`Queued, but an earlier message failed: ${previous}`, true);
  return reply(ahead ? `Queued behind ${ahead} message(s).` : "Speaking.");
}

function handle({ method, params }) {
  switch (method) {
    case "initialize":
      return {
        protocolVersion: PROTOCOLS.includes(params?.protocolVersion) ? params.protocolVersion : PROTOCOLS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "speak-aloud", version: VERSION },
        instructions: GUIDANCE,
      };
    case "ping":
      return {};
    case "tools/list":
      return { tools: [TOOL] };
    case "tools/call":
      if (params?.name !== TOOL.name) throw { code: -32602, message: `Unknown tool: ${params?.name}` };
      return speak(params.arguments);
    default:
      throw { code: -32601, message: `Method not found: ${method}` };
  }
}

const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");

const input = readline.createInterface({ input: process.stdin });
input.on("line", (line) => {
  if (!line.trim()) return;
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    return send({ id: null, error: { code: -32700, message: "Parse error" } });
  }
  if (request?.id === undefined || !request.method) return; // notification or response
  try {
    send({ id: request.id, result: handle(request) });
  } catch (e) {
    send({ id: request.id, error: { code: e.code ?? -32603, message: e.message } });
  }
});
input.on("close", () => process.exit(0));
