// Whatever this prints is added to Claude's context for the session.
const fs = require("node:fs");
const { guidance, validId } = require("../server/shared.js");

const { session_id: id } = JSON.parse(fs.readFileSync(0, "utf8"));
if (!validId(id)) throw new Error("SessionStart input has no usable session_id");
console.log(`Current speech settings for this conversation, chosen by the user: ${guidance(id)}`);
