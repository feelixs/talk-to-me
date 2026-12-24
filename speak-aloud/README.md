# speak-aloud

Gives Claude a `speak` tool, so it decides what to say aloud separately from what it types. It returns immediately while macOS `say` plays the audio. Free and offline.

| Where | Install |
|---|---|
| Cowork (sessions on your computer) and Code | Customize > Plugins > Add > Upload plugin: `speak-aloud.plugin` |
| Chat | Open `speak-aloud.mcpb` with the Claude desktop app |
| Terminal, for development | `claude --plugin-dir ./speak-aloud` |

It needs macOS and Node 18+. The voice is the one set in System Settings > Accessibility > Spoken Content.

Speech is on by default. `/speak` toggles it for every conversation, and the choice is remembered (`~/.speak-aloud/off`). In Chat, which has no plugin commands, say "turn speech off" or "turn speech on".

## Customizing

Just tell Claude, for example "tell me more when you talk". That changes the current conversation only; say "always" or "from now on" to change every conversation. "Go back to normal" resets.

| Setting | Values (default first) |
|---|---|
| `enabled` | on, off |
| `length` | title, sentence, summary, detailed |
| `style` | any instruction, such as "be funnier" (none) |
| `updates` | phases, none, frequent |
| `final_message`, `quick_answers`, `alerts` | on, off |
| `voice` | any installed macOS voice (system voice) |
| `speed` | 100 to 400 words per minute (voice's own speed) |
| `volume` | 0 to 100 percent (100) |
| `say_name` | off, on |
| `when_busy` | queue, replace |

Settings are stored in `~/.speak-aloud/`.

## Development

- Test: `node --test speak-aloud/test/*.test.js`
- Build: `./speak-aloud/build.sh` (writes to `dist/`)

Limits: messages queue within one session, but two sessions can talk over each other. Closing a session drops messages still waiting in the queue.
