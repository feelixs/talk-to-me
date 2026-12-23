#!/bin/sh
# Builds both packages into ../dist: .plugin (Code, Cowork) and .mcpb (Chat).
set -eu
cd "$(dirname "$0")"
mkdir -p ../dist
rm -f ../dist/speak-aloud.plugin ../dist/speak-aloud.mcpb
zip -qr ../dist/speak-aloud.plugin .claude-plugin .mcp.json server skills hooks README.md
zip -qr ../dist/speak-aloud.mcpb manifest.json server README.md
ls -l ../dist
