#!/bin/sh
# One command to a free HTTPS URL on Cloudflare Pages.
# The first time, the owner runs: npx wrangler login
# Optional: in the Pages project settings, set SARVAM_API_KEY (and SARVAM_TTS_SPEAKER).
# The key stays on Cloudflare. The browser never sees it.
set -e
cd "$(dirname "$0")/.."
npm test
npm run build
npx --yes wrangler pages deploy dist --project-name voice-khata --commit-dirty=true
