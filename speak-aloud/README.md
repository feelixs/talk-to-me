# speak-aloud

Gives Claude a `speak` tool, so it decides what to say aloud separately from what it types. It returns immediately while macOS `say` plays the audio. Free and offline.

| Where | Install |
|---|---|
| Cowork (sessions on your computer) and Code | Customize > Plugins > Add > Upload plugin: `speak-aloud.plugin` |
| Chat | Open `speak-aloud.mcpb` with the Claude desktop app |
| Terminal, for development | `claude --plugin-dir ./speak-aloud` |

It needs macOS and Node 18+. The voice is the one set in System Settings > Accessibility > Spoken Content.

- Test: `node --test speak-aloud/test/*.test.js`
- Build: `./speak-aloud/build.sh` (writes to `dist/`)

Limits: messages queue within one session, but two sessions can talk over each other. Closing a session drops messages still waiting in the queue.
