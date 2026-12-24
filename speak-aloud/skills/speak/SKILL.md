---
name: speak
description: Toggle Claude's spoken messages on or off for every conversation.
disable-model-invocation: true
allowed-tools: mcp__plugin_speak-aloud_speak-aloud__speech_settings, mcp__plugin_speak-aloud_speak-aloud__speak
---

The user ran /speak to flip speech on or off. Call the `speech_settings` tool exactly once with only `toggle` set to true, plus this conversation's id if you have one.

- If the result says speech is ON, call `speak` with "Speech on." and reply only: "Speech is on."
- If it says OFF, do not speak. Reply only: "Speech is off. Run /speak to turn it back on."
