#!/bin/sh
# Builds both packages into dist/: .plugin (Code, Cowork) and .mcpb (Chat).
set -eu
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/talk-to-me.plugin dist/talk-to-me.mcpb
zip -qr dist/talk-to-me.plugin .claude-plugin/plugin.json .mcp.json server skills hooks README.md LICENSE
zip -qr dist/talk-to-me.mcpb manifest.json server README.md LICENSE
ls -l dist
