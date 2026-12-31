#!/usr/bin/env bash
# Bundles the phone-agent server and the local ConversationRelay simulator into dist-twilio/.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist-twilio
BANNER="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
npx esbuild server/twilio/server.ts --bundle --format=esm --platform=node --outfile=dist-twilio/server.mjs --banner:js="$BANNER" --log-level=warning
npx esbuild server/twilio/simulate.ts --bundle --format=esm --platform=node --outfile=dist-twilio/simulate.mjs --banner:js="$BANNER" --log-level=warning
cp server/twilio/dashboard.html dist-twilio/dashboard.html
echo "built dist-twilio/"
