---
name: speak
description: Toggle Claude's spoken messages on or off for every conversation.
disable-model-invocation: true
allowed-tools: mcp__plugin_speak-aloud_speak-aloud__set_speech, mcp__plugin_speak-aloud_speak-aloud__speak
---

The user ran /speak to flip speech on or off. Call the `set_speech` tool exactly once with state "toggle".

- If the result says speech is ON, call `speak` with "Speech on." and reply only: "Speech is on."
- If it says OFF, do not speak. Reply only: "Speech is off. Run /speak to turn it back on."
