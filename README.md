# talk-to-me

Claude talks to you while it works. It decides what to say aloud separately from what it types, so you get a short spoken heads-up as each phase finishes and when it's done, without having the whole reply read to you.

> "Sales data created." ... "Tests passing, writing the report." ... "All four phases done."

It uses the voices built into macOS, so it's free, works offline and needs no API key. Each spoken message is a small tool call, which uses a few tokens.

**Requirements:** macOS and Node 18+.

**On by default:** once installed, Claude speaks in every conversation. Run `/speak` to turn that off or on everywhere; the choice is remembered.

## Install

**Claude Code**

```
/plugin marketplace add feelixs/talk-to-me
/plugin install talk-to-me@talk-to-me
```

**Claude desktop app:** download the file for the tab you use.

| Tab | Download | Install |
|---|---|---|
| Cowork (sessions on your computer) and Code | [talk-to-me.plugin](https://github.com/feelixs/talk-to-me/releases/latest/download/talk-to-me.plugin) | Customize > Plugins > Add > Upload plugin |
| Chat | [talk-to-me.mcpb](https://github.com/feelixs/talk-to-me/releases/latest/download/talk-to-me.mcpb) | Open the file with the Claude app |

Tested in Claude Code. Cowork and Chat are not fully tested yet. Chat has no `/speak` command; say "turn speech off" instead.

Start a new session after installing, and choose "always allow" when Claude first asks to use `speak`.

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

Settings are stored in `~/.talk-to-me/`.

## Limits

- Sessions on the same Mac take turns speaking, so a message can arrive a little late when several are busy. Say "say which chat you are" to tell them apart.
- Closing a session drops messages still waiting to be spoken.
- Claude chooses when to call the tool, so it may occasionally skip a message.

## Development

- Try it: `claude --plugin-dir .`
- Test: `node --test test/*.test.js`
- Build: `./build.sh` (writes both files to `dist/`)

## License

MIT
